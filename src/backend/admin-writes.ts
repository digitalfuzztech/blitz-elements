import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import { ApiError } from "./http.ts";
import {
  rows,
  permit,
  text,
  transaction,
  retryTransaction,
  audit,
  alert,
  type Actor,
} from "./admin-common.ts";
import { randomHex, digest, passwordHash } from "./crypto.ts";
import { enqueue } from "./mail.ts";
import { contactEmail } from "./validation.ts";
import { phase35Ready } from "./access-grants.ts";
export async function adminWrite(
  c: PoolConnection,
  path: string,
  data: Record<string, unknown>,
  a: Actor,
  session: RowDataPacket,
  correlation: string,
  origin: string,
) {
  const time = Math.floor(Date.now() / 1000);
  if (
    data["type"] === "business" &&
    (await phase35Ready(c)) &&
    (
      await rows(
        c,
        "SELECT business_id FROM be_admin_testing_workspaces WHERE business_id=?",
        [String(data["id"] ?? "")],
      )
    ).length
  )
    throw new ApiError(
      403,
      "protected_testing_workspace",
      "Use the isolated testing workspace controls.",
    );
  const recent = () => {
    if (
      !session["mfa_at"] ||
      time - Number(session["mfa_at"]) > 300 ||
      time - Number(session["reauth_at"]) > 300
    )
      throw new ApiError(
        403,
        "reauthentication_required",
        "Confirm your password and second factor again.",
      );
  };
  const record = (
    action: string,
    type: string,
    id: string,
    reason: string,
    before: object = {},
    after: object = {},
    business: string | null = null,
  ) =>
    audit(c, a, correlation, action, type, id, reason, before, after, business);
  if (path === "/administration/profile") {
    await permit(c, a, "platform.account.self", String(a.platformRole));
    const name = text(data, "name", 120),
      phone = text(data, "phone", 40, false);
    return transaction(c, async () => {
      await c.execute("UPDATE be_users SET name=? WHERE id=?", [
        name,
        a.userId,
      ]);
      await c.execute("UPDATE be_contacts SET phone=? WHERE user_id=?", [
        phone,
        a.userId,
      ]);
      await record(
        "profile_updated",
        "user",
        a.userId,
        "Self profile update",
        {},
        { name },
      );
      return {
        message: "Profile updated. Protected email and roles are unchanged.",
      };
    });
  }
  if (path === "/administration/notifications") {
    await permit(c, a, "platform.account.self", String(a.platformRole));
    const id = data["id"] ?? "all";
    if (typeof id !== "string")
      throw new ApiError(422, "invalid_id", "Invalid notification.");
    if (id === "all")
      await c.execute(
        "UPDATE be_admin_notifications SET read_at=UTC_TIMESTAMP() WHERE user_id=? AND read_at IS NULL",
        [a.userId],
      );
    else {
      if (
        !(
          await rows(
            c,
            "SELECT id FROM be_admin_notifications WHERE id=? AND user_id=?",
            [id, a.userId],
          )
        ).length
      )
        throw new ApiError(404, "not_found", "Notification unavailable.");
      await c.execute(
        "UPDATE be_admin_notifications SET read_at=COALESCE(read_at,UTC_TIMESTAMP()) WHERE id=? AND user_id=?",
        [id, a.userId],
      );
    }
    return { message: "Notifications updated." };
  }
  const target = async (id: string) => {
    if (
      id === a.userId ||
      (
        await rows(c, "SELECT user_id FROM be_platform_roles WHERE user_id=?", [
          id,
        ])
      ).length
    )
      throw new ApiError(
        403,
        "protected_account",
        "Platform administrator accounts are protected.",
      );
    const row = (
      await rows(c, "SELECT id,status FROM be_users WHERE id=? FOR UPDATE", [
        id,
      ])
    )[0];
    if (!row) throw new ApiError(404, "not_found", "Subscriber not found.");
    return row;
  };
  const status =
    /^\/administration\/(subscribers|businesses)\/(\d+)\/status$/.exec(path);
  if (status) {
    const type = status[1] === "subscribers" ? "user" : "business",
      id = status[2]!;
    await permit(
      c,
      a,
      type === "user"
        ? "platform.subscribers.manage"
        : "platform.businesses.manage",
    );
    recent();
    const reason = text(data, "reason", 1000),
      action = text(data, "action", 20);
    if (!["suspend", "restore"].includes(action))
      throw new ApiError(422, "invalid_action", "Invalid action.");
    return transaction(c, async () => {
      if (
        type === "business" &&
        (await phase35Ready(c)) &&
        (
          await rows(
            c,
            "SELECT business_id FROM be_admin_testing_workspaces WHERE business_id=?",
            [id],
          )
        ).length
      )
        throw new ApiError(
          403,
          "protected_testing_workspace",
          "Internal testing workspaces are not customer administration targets.",
        );
      const r =
        type === "user"
          ? await target(id)
          : (
              await rows(
                c,
                "SELECT business_id,status FROM be_business_identity WHERE business_id=? FOR UPDATE",
                [id],
              )
            )[0];
      if (!r)
        throw new ApiError(404, "not_found", "Central business not found.");
      let next = action === "suspend" ? "suspended" : "active";
      if (
        (action === "restore" && r["status"] !== "suspended") ||
        (action === "suspend" &&
          !["pending", "active"].includes(String(r["status"])))
      )
        throw new ApiError(
          409,
          "invalid_transition",
          "Invalid status transition.",
        );
      if (type === "user" && action === "restore") {
        const history = await rows(
          c,
          "SELECT DISTINCT previous_status FROM be_admin_status_history WHERE user_id=? AND new_status='suspended' AND created_at=(SELECT MAX(created_at) FROM be_admin_status_history WHERE user_id=? AND new_status='suspended')",
          [id, id],
        );
        if (history.length !== 1)
          throw new ApiError(
            409,
            "review_required",
            "Suspension history requires review before restoration.",
          );
        next =
          history[0]!["previous_status"] === "pending" ? "pending" : "active";
      }
      if (type === "user") {
        await c.execute(
          "UPDATE be_users SET status=?,session_version=session_version+1 WHERE id=?",
          [next, id],
        );
        await c.execute(
          "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
          [time, id],
        );
      } else {
        await c.execute(
          "UPDATE be_business_identity SET status=? WHERE business_id=?",
          [next, id],
        );
        await c.execute(
          "UPDATE be_auth_sessions SET revoked_at=? WHERE membership_id IN(SELECT id FROM be_memberships WHERE business_id=?) AND revoked_at IS NULL",
          [time, id],
        );
      }
      await c.execute(
        "INSERT INTO be_admin_status_history(id,actor_id,user_id,business_id,previous_status,new_status,reason) VALUES (?,?,?,?,?,?,?)",
        [
          randomHex(16),
          a.userId,
          type === "user" ? id : null,
          type === "business" ? id : null,
          r["status"],
          next,
          reason,
        ],
      );
      await record(
        type + "_" + action,
        type,
        id,
        reason,
        { status: r["status"] },
        { status: next },
        type === "business" ? id : null,
      );
      await c.execute(
        "INSERT INTO be_security_events(id,user_id,business_id,event,result,correlation_id) VALUES (?,?,?,?,?,?)",
        [
          randomHex(16),
          a.userId,
          type === "business" ? id : null,
          type + "_" + action,
          "success",
          correlation,
        ],
      );
      await alert(c, type + " " + action, "Record " + id + " status changed.");
      return { message: "Status updated. A fresh login is required." };
    });
  }
  const revoke = /^\/administration\/subscribers\/(\d+)\/sessions$/.exec(path);
  if (revoke) {
    await permit(c, a, "platform.subscribers.manage");
    recent();
    const id = revoke[1]!,
      reason = text(data, "reason", 1000);
    return transaction(c, async () => {
      await target(id);
      const member = data["membershipId"];
      if (
        member !== undefined &&
        (typeof member !== "string" ||
          !(
            await rows(
              c,
              "SELECT id FROM be_memberships WHERE id=? AND user_id=?",
              [member, id],
            )
          ).length)
      )
        throw new ApiError(404, "not_found", "Membership unavailable.");
      const [result] = await c.execute<ResultSetHeader>(
        "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL" +
          (member !== undefined ? " AND membership_id=?" : ""),
        member !== undefined ? [time, id, member] : [time, id],
      );
      await record(
        "subscriber_sessions_revoked",
        "user",
        id,
        reason,
        {},
        { membershipId: member ?? null, revoked: result.affectedRows },
      );
      return {
        message: "Authorized sessions revoked.",
        revoked: result.affectedRows,
      };
    });
  }
  const catalogue = /^\/administration\/catalogue\/([a-z0-9-]+)$/.exec(path);
  if (catalogue) {
    await permit(c, a, "platform.catalogue.manage");
    recent();
    const id = catalogue[1]!,
      reason = text(data, "reason", 1000);
    if (
      ["enabled", "operational", "purchasable", "launched"].some(
        (k) => k in data,
      )
    )
      throw new ApiError(
        422,
        "not_launched",
        "Technical availability cannot be changed.",
      );
    const name = text(data, "name", 120),
      description = text(data, "description", 500),
      lifecycle = text(data, "lifecycle", 20),
      order = data["displayOrder"];
    if (
      !["coming_soon", "not_launched", "maintenance", "disabled"].includes(
        lifecycle,
      ) ||
      typeof order !== "number" ||
      !Number.isInteger(order) ||
      order < 0 ||
      order > 100
    )
      throw new ApiError(422, "not_launched", "Products remain unavailable.");
    return transaction(c, async () => {
      const old = (
        await rows(
          c,
          "SELECT * FROM be_foundation_catalogue WHERE product_id=? FOR UPDATE",
          [id],
        )
      )[0];
      if (!old) throw new ApiError(404, "not_found", "Product not found.");
      const visible = data["visible"] === true ? 1 : 0;
      await c.execute(
        "UPDATE be_foundation_catalogue SET name=?,description=?,lifecycle=?,display_order=?,visible=? WHERE product_id=?",
        [name, description, lifecycle, order, visible, id],
      );
      await record(
        "catalogue_updated",
        "product",
        id,
        reason,
        { lifecycle: old["lifecycle"] },
        { lifecycle, visible },
      );
      return {
        message:
          "Catalogue metadata updated. Operational access remains unavailable.",
      };
    });
  }
  const legacy = /^\/administration\/legacy\/(\d+)$/.exec(path);
  if (legacy) {
    await permit(c, a, "platform.legacy.review");
    recent();
    const id = legacy[1]!,
      reason = text(data, "reason", 1000),
      status = text(data, "status", 30);
    if (!["pending", "quarantined", "reviewed_no_grant"].includes(status))
      throw new ApiError(
        422,
        "invalid_review",
        "Review cannot grant authority.",
      );
    return transaction(c, async () => {
      if (
        !(
          await rows(
            c,
            "SELECT user_id FROM be_identity_review WHERE user_id=? FOR UPDATE",
            [id],
          )
        ).length
      )
        throw new ApiError(404, "not_found", "Review not found.");
      await c.execute(
        "INSERT INTO be_legacy_decisions(user_id,status,reviewer_id,reason) VALUES (?,?,?,?) ON DUPLICATE KEY UPDATE status=VALUES(status),reviewer_id=VALUES(reviewer_id),reason=VALUES(reason),reviewed_at=UTC_TIMESTAMP()",
        [id, status, a.userId, reason],
      );
      await record(
        "legacy_reviewed",
        "user",
        id,
        reason,
        {},
        { status, authorityGranted: false },
      );
      await alert(
        c,
        "Legacy review updated",
        "Identity " + id + " reviewed without granting authority.",
      );
      return { message: "Review recorded. No authority granted." };
    });
  }
  if (path.startsWith("/administration/invitations")) {
    await permit(c, a, "platform.invitations.manage");
    recent();
    const reason = text(data, "reason", 1000),
      action = data["action"] ?? "create";
    if (action === "create" && path === "/administration/invitations") {
      const name = text(data, "name", 120),
        email = contactEmail(data["contactEmail"]),
        phone = text(data, "phone", 40, false),
        hint = text(data, "businessNameHint", 120, false),
        reference = text(data, "reference", 200, false);
      if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email))
        throw new ApiError(422, "invalid_email", "Invalid email.");
      const hash = await passwordHash(randomHex());
      return retryTransaction(c, async () => {
        const key = digest("admin-owner|" + a.userId + "|" + email);
        await c.execute(
          "INSERT IGNORE INTO be_invitation_requests(request_key) VALUES (?)",
          [key],
        );
        const request = (
          await rows(
            c,
            "SELECT invitation_id FROM be_invitation_requests WHERE request_key=? FOR UPDATE",
            [key],
          )
        )[0]!;
        if (request["invitation_id"])
          return {
            message:
              "An owner invitation already exists. Review it before resending.",
            invitationId: request["invitation_id"],
          };
        if (
          (
            await rows(
              c,
              "SELECT id FROM be_login_identifiers WHERE identifier=?",
              [email],
            )
          ).length
        )
          throw new ApiError(
            409,
            "identity_exists",
            "An identity reservation already exists. Review it before proceeding.",
          );
        const [user] = await c.execute<ResultSetHeader>(
          "INSERT INTO be_users(email,name,password_hash) VALUES (?,?,?)",
          [email, name, hash],
        );
        const uid = String(user.insertId);
        await c.execute(
          "INSERT INTO be_contacts(user_id,email,phone) VALUES (?,?,?)",
          [uid, email, phone],
        );
        const [login] = await c.execute<ResultSetHeader>(
          "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
          [email, uid],
        );
        await c.execute(
          "INSERT INTO be_pending_owners(user_id,business_name_hint,admin_reference) VALUES (?,?,?)",
          [uid, hint, reference],
        );
        const id = randomHex(16),
          raw = randomHex();
        await c.execute(
          "INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,issuer_id,token_hash,expires_at) VALUES (?,?,?,?,'main_owner',?,?,?)",
          [id, uid, login.insertId, email, a.userId, digest(raw), time + 86400],
        );
        const job = await enqueue(
          c,
          email,
          "Blitz Elements owner invitation",
          origin + "/activate-account#token=" + raw,
        );
        await c.execute(
          "INSERT INTO be_invitation_delivery(invitation_id,outbox_id,issuer_id) VALUES (?,?,?)",
          [id, job, a.userId],
        );
        await c.execute(
          "UPDATE be_invitation_requests SET invitation_id=? WHERE request_key=?",
          [id, key],
        );
        await record(
          "owner_invitation_created",
          "invitation",
          id,
          reason,
          {},
          { userId: uid, businessCreated: false },
        );
        await alert(
          c,
          "Owner invitation created",
          "A pending owner was invited. No business has been created.",
        );
        return {
          message: "Invitation queued. No business workspace was created.",
          invitationId: id,
        };
      });
    }
    const id = /^\/administration\/invitations\/([a-f0-9]{32})$/.exec(
      path,
    )?.[1];
    if (!id || !["revoke", "resend"].includes(String(action)))
      throw new ApiError(422, "invalid_action", "Invalid action.");
    return transaction(c, async () => {
      const i = (
        await rows(
          c,
          "SELECT i.*,c.email FROM be_identity_invitations i JOIN be_pending_owners p ON p.user_id=i.user_id JOIN be_contacts c ON c.user_id=i.user_id WHERE i.id=? FOR UPDATE",
          [id],
        )
      )[0];
      if (!i || i["accepted_at"] || i["revoked_at"])
        throw new ApiError(
          409,
          "invitation_unavailable",
          "Pending invitation unavailable.",
        );
      const delivery = (
        await rows(
          c,
          "SELECT outbox_id FROM be_invitation_delivery WHERE invitation_id=?",
          [id],
        )
      )[0];
      if (delivery)
        await c.execute(
          "UPDATE be_security_outbox SET status='expired',payload_cipher=NULL WHERE id=? AND status IN ('pending','processing')",
          [delivery["outbox_id"]],
        );
      if (action === "revoke")
        await c.execute(
          "UPDATE be_identity_invitations SET revoked_at=? WHERE id=?",
          [time, id],
        );
      else {
        const raw = randomHex();
        await c.execute(
          "UPDATE be_identity_invitations SET token_hash=?,expires_at=? WHERE id=?",
          [digest(raw), time + 86400, id],
        );
        const job = await enqueue(
          c,
          String(i["email"]),
          "Blitz Elements owner invitation",
          origin + "/activate-account#token=" + raw,
        );
        await c.execute(
          "UPDATE be_invitation_delivery SET outbox_id=? WHERE invitation_id=?",
          [job, id],
        );
      }
      await record("owner_invitation_" + action, "invitation", id, reason);
      await alert(c, "Owner invitation " + action, "Invitation updated.");
      return {
        message: "Invitation updated. Previous links cannot be reused.",
      };
    });
  }
  throw new ApiError(404, "not_found", "Administrative endpoint unavailable.");
}
