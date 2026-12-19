import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { digest, randomHex, passwordHash, seal } from "./crypto.ts";
import { enqueue } from "./mail.ts";
import { ApiError } from "./http.ts";
import { rateLimit } from "./rate-limits.ts";
import { centralPassword } from "./validation.ts";
import { text } from "./admin-common.ts";

const invalid = () =>
  new ApiError(400, "invalid_token", "This link is invalid or expired.");
export async function identityAction(
  c: PoolConnection,
  path: string,
  data: Record<string, unknown>,
  origin: string,
  scope: (c: PoolConnection, r: RowDataPacket) => Promise<unknown>,
  event: (name: string, user: string) => Promise<unknown>,
  contactAllowed: (user: RowDataPacket) => Promise<boolean> = async (user) =>
    !!user["verified_at"],
) {
  const now = Math.floor(Date.now() / 1000);
  const one = async (sql: string, args: (string | number)[]) => {
    const [r] = await c.execute<RowDataPacket[]>(sql, args);
    return r[0];
  };
  if (
    ![
      "/auth/forgot-password",
      "/auth/reset-password",
      "/auth/activate",
      "/auth/verify-contact",
    ].includes(path)
  )
    throw new ApiError(404, "not_found", "Endpoint not available.");
  const token = path === "/auth/forgot-password" ? "" : text(data, "token", 64);
  if (path === "/auth/forgot-password") {
    await seal(
      "recovery-configuration-check",
      process.env["MFA_ENCRYPTION_KEY"] ?? "",
    );
    const identifier = String(data["identifier"] ?? data["email"] ?? "")
      .trim()
      .toLowerCase();
    if (
      identifier.length > 254 ||
      !/^[a-z0-9][a-z0-9._+-]*@[a-z0-9][a-z0-9.-]*\.[a-z]{2,}$/.test(identifier)
    )
      throw new ApiError(
        422,
        "invalid_identifier",
        "Enter a valid email or Business Login ID.",
      );
    if (!process.env["MAIL_TRANSPORT"])
      throw new ApiError(503, "mail_unavailable", "Email is not configured.");
    let id = await one(
      "SELECT l.*,ct.email,ct.verified_at FROM be_login_identifiers l JOIN be_contacts ct ON ct.user_id=l.user_id JOIN be_users u ON u.id=l.user_id WHERE l.identifier=? AND l.status='active' AND u.status='active'",
      [identifier],
    );
    if (id && !(await contactAllowed(id))) id = undefined;
    let eligible = !!id;
    if (id) {
      try {
        await scope(c, id);
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) eligible = false;
        else throw e;
      }
    }
    if (eligible && id) {
      try {
        await rateLimit(
          c,
          "central-recovery-user|account|" + String(id["user_id"]),
          10,
        );
      } catch (e) {
        if (e instanceof ApiError && e.status === 429)
          return {
            message: "If eligible, a recovery email has been requested.",
          };
        throw e;
      }
      const raw = randomHex();
      await c.beginTransaction();
      try {
        await one("SELECT id FROM be_users WHERE id=? FOR UPDATE", [
          id["user_id"],
        ]);
        await c.execute(
          "UPDATE be_identity_resets SET used_at=? WHERE user_id=? AND used_at IS NULL",
          [now, id["user_id"]],
        );
        await c.execute(
          "INSERT INTO be_identity_resets(id,user_id,identifier_id,token_hash,expires_at) VALUES (?,?,?,?,?)",
          [randomHex(16), id["user_id"], id["id"], digest(raw), now + 1800],
        );
        await enqueue(
          c,
          String(id["email"]),
          "Blitz Elements account recovery",
          origin + "/reset-password#token=" + raw,
        );
        await event("password_recovery_initiated", String(id["user_id"]));
        await c.commit();
      } catch (e) {
        await c.rollback();
        throw e;
      }
    }
    return { message: "If eligible, a recovery email has been requested." };
  }
  const hash =
    path === "/auth/verify-contact"
      ? null
      : await passwordHash(centralPassword(data));
  await c.beginTransaction();
  try {
    if (path === "/auth/activate") {
      const i = await one(
        "SELECT * FROM be_identity_invitations WHERE token_hash=? FOR UPDATE",
        [digest(token)],
      );
      if (
        !i ||
        i["accepted_at"] ||
        i["revoked_at"] ||
        Number(i["expires_at"]) <= now
      )
        throw invalid();
      const u = await one("SELECT * FROM be_users WHERE id=? FOR UPDATE", [
        i["user_id"],
      ]);
      const contact = await one(
        "SELECT email FROM be_contacts WHERE user_id=?",
        [i["user_id"]],
      );
      if (
        !u ||
        u["status"] !== "pending" ||
        contact?.["email"] !== i["recipient"]
      )
        throw invalid();
      if (i["membership_id"]) {
        const m = await one(
          "SELECT m.role,m.status,bi.status AS business_status FROM be_memberships m JOIN be_business_identity bi ON bi.business_id=m.business_id WHERE m.id=? AND m.user_id=? FOR UPDATE",
          [i["membership_id"], i["user_id"]],
        );
        if (
          !m ||
          m["role"] !== i["role"] ||
          m["status"] !== "pending" ||
          m["business_status"] !== "active"
        )
          throw invalid();
        await c.execute(
          "UPDATE be_memberships SET status='active' WHERE id=? AND user_id=?",
          [i["membership_id"], i["user_id"]],
        );
      } else if (
        i["role"] === "main_owner" &&
        (await one(
          "SELECT user_id FROM be_pending_owners WHERE user_id=? AND status='pending'",
          [i["user_id"]],
        ))
      ) {
        await c.execute(
          "UPDATE be_pending_owners SET status='activated' WHERE user_id=?",
          [i["user_id"]],
        );
        await c.execute(
          "INSERT INTO be_admin_notifications(id,user_id,title,body,destination) SELECT ?,issuer_id,'Owner invitation accepted','The invited owner verified their email. Onboarding remains pending.','/admin/products?view=invitations' FROM be_identity_invitations WHERE id=? AND issuer_id IS NOT NULL",
          [randomHex(16), i["id"]],
        );
      } else if (
        !(await one(
          "SELECT user_id FROM be_platform_roles WHERE user_id=? AND role=? AND enabled=1",
          [i["user_id"], i["role"]],
        ))
      )
        throw invalid();
      await c.execute(
        "UPDATE be_users SET password_hash=?,status='active',email_verified_at=UTC_TIMESTAMP() WHERE id=?",
        [hash, i["user_id"]],
      );
      await c.execute(
        "UPDATE be_contacts SET verified_at=UTC_TIMESTAMP() WHERE user_id=?",
        [i["user_id"]],
      );
      await c.execute(
        "UPDATE be_identity_invitations SET accepted_at=? WHERE id=?",
        [now, i["id"]],
      );
      await event("invitation_accepted", String(i["user_id"]));
      await event("account_activation", String(i["user_id"]));
    } else if (path === "/auth/reset-password") {
      const t = await one(
        "SELECT * FROM be_identity_resets WHERE token_hash=? FOR UPDATE",
        [digest(token)],
      );
      if (!t || t["used_at"] || Number(t["expires_at"]) <= now) throw invalid();
      if (
        !(await one(
          "SELECT id FROM be_users WHERE id=? AND status='active' FOR UPDATE",
          [t["user_id"]],
        ))
      )
        throw invalid();
      const id = await one(
        "SELECT * FROM be_login_identifiers WHERE id=? AND user_id=? AND status='active'",
        [t["identifier_id"], t["user_id"]],
      );
      if (!id) throw invalid();
      await scope(c, id);
      await c.execute(
        "UPDATE be_users SET password_hash=?,session_version=session_version+1 WHERE id=?",
        [hash, t["user_id"]],
      );
      await c.execute(
        "UPDATE be_auth_sessions SET revoked_at=? WHERE user_id=? AND revoked_at IS NULL",
        [now, t["user_id"]],
      );
      await c.execute(
        "UPDATE be_identity_resets SET used_at=? WHERE user_id=? AND used_at IS NULL",
        [now, t["user_id"]],
      );
      await event("password_recovery_completed", String(t["user_id"]));
      const contact = await one(
        "SELECT email FROM be_contacts WHERE user_id=?",
        [t["user_id"]],
      );
      if (contact)
        await enqueue(
          c,
          String(contact["email"]),
          "Blitz Elements account security",
          "Your account password was recovered.",
        );
    } else {
      const t = await one(
        "SELECT * FROM be_tokens WHERE token_hash=? AND kind='contact' FOR UPDATE",
        [digest(token)],
      );
      if (
        !t ||
        t["consumed_at"] ||
        Date.parse(String(t["expires_at"]) + "Z") <= Date.now()
      )
        throw invalid();
      if (
        !(await one(
          "SELECT id FROM be_users WHERE id=? AND status='active' FOR UPDATE",
          [t["user_id"]],
        ))
      )
        throw invalid();
      await c.execute(
        "UPDATE be_contacts SET verified_at=UTC_TIMESTAMP() WHERE user_id=?",
        [t["user_id"]],
      );
      await c.execute(
        "UPDATE be_users SET email_verified_at=UTC_TIMESTAMP() WHERE id=?",
        [t["user_id"]],
      );
      await c.execute(
        "UPDATE be_tokens SET consumed_at=UTC_TIMESTAMP() WHERE user_id=? AND kind='contact' AND consumed_at IS NULL",
        [t["user_id"]],
      );
      await event("contact_verified", String(t["user_id"]));
    }
    await c.commit();
  } catch (e) {
    await c.rollback();
    throw e;
  }
  return {
    message:
      path === "/auth/activate"
        ? "Account activated. Sign in to enroll your authenticator."
        : path === "/auth/reset-password"
          ? "Password updated. Sign in with your second factor."
          : "Contact email verified. Two-factor authentication remains required.",
  };
}
