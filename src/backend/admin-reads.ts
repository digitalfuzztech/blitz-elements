import type { PoolConnection } from "mysql2/promise";
import { ApiError } from "./http.ts";

import { phase35Ready } from "./access-grants.ts";
import {
  rows,
  permit,
  filters,
  listing,
  type Actor,
  type Values,
} from "./admin-common.ts";
export async function adminReads(
  c: PoolConnection,
  path: string,
  a: Actor,
  url: URL,
  context: object,
) {
  const { q, get } = filters(url);
  const testing35 = await phase35Ready(c);
  const where: string[] = [],
    args: Values = [];
  const match = /^\/administration\/(subscribers|businesses)\/(\d+)$/.exec(
    path,
  );
  if (path === "/administration/subscribers" || match?.[1] === "subscribers") {
    await permit(c, a, "platform.subscribers.view");
    where.push(
      "NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)",
    );
    const select =
        "SELECT u.id,u.name,u.status,u.created_at,c.email AS contact_email,c.phone,c.verified_at,(SELECT COUNT(*) FROM be_mfa f WHERE f.user_id=u.id AND f.verified_at IS NOT NULL) AS mfa_enrolled",
      from = "FROM be_users u JOIN be_contacts c ON c.user_id=u.id";
    if (match) {
      const id = match[2]!;
      const record = (
        await rows(
          c,
          select + " " + from + " WHERE " + where[0] + " AND u.id=?",
          [id],
        )
      )[0];
      if (!record)
        throw new ApiError(404, "not_found", "Subscriber not found.");
      return {
        record,
        identifiers: await rows(
          c,
          "SELECT id,identifier,kind,status,membership_id FROM be_login_identifiers WHERE user_id=?",
          [id],
        ),
        memberships: await rows(
          c,
          "SELECT m.id,m.business_id,b.name,m.role,m.status FROM be_memberships m JOIN be_businesses b ON b.id=m.business_id WHERE m.user_id=?",
          [id],
        ),
        history: await rows(
          c,
          "SELECT action,reason,created_at,actor_id FROM be_admin_audit WHERE target_type='user' AND target_id=? ORDER BY created_at DESC LIMIT 50",
          [id],
        ),
      };
    }
    if (q) {
      where.push(
        "(u.name LIKE ? OR c.email LIKE ? OR EXISTS(SELECT 1 FROM be_login_identifiers l WHERE l.user_id=u.id AND l.identifier LIKE ?))",
      );
      args.push("%" + q + "%", "%" + q + "%", "%" + q + "%");
    }
    if (get("status")) {
      where.push("u.status=?");
      args.push(get("status"));
    }
    if (get("activation"))
      where.push(
        get("activation") === "verified"
          ? "c.verified_at IS NOT NULL"
          : "c.verified_at IS NULL",
      );
    if (get("business") || get("role")) {
      let condition =
        "EXISTS(SELECT 1 FROM be_memberships m WHERE m.user_id=u.id";
      for (const [key, col] of [
        ["business", "business_id"],
        ["role", "role"],
      ])
        if (get(key!)) {
          condition += " AND m." + col + "=?";
          args.push(get(key!));
        }
      where.push(condition + ")");
    }
    return listing(c, url, select, from, where, args);
  }
  if (path === "/administration/businesses" || match?.[1] === "businesses") {
    await permit(c, a, "platform.businesses.view");
    if (testing35)
      where.push(
        "NOT EXISTS(SELECT 1 FROM be_admin_testing_workspaces aw WHERE aw.business_id=b.id)",
      );
    const select =
        "SELECT b.id,b.name,b.business_type,b.created_at,bi.namespace,COALESCE(bi.status,'legacy_review') AS status,ou.name AS main_owner,CASE WHEN b.business_type='Pending onboarding' THEN 'pending' ELSE 'not_recorded' END AS onboarding_status,(SELECT COUNT(*) FROM be_memberships m WHERE m.business_id=b.id) AS membership_count",
      from =
        "FROM be_businesses b LEFT JOIN be_business_identity bi ON bi.business_id=b.id LEFT JOIN be_ownership o ON o.business_id=b.id LEFT JOIN be_memberships om ON om.id=o.membership_id LEFT JOIN be_users ou ON ou.id=om.user_id";
    if (match) {
      const id = match[2]!;
      const record = (
        await rows(
          c,
          select +
            " " +
            from +
            " WHERE b.id=?" +
            "" +
            (testing35
              ? " AND NOT EXISTS(SELECT 1 FROM be_admin_testing_workspaces aw WHERE aw.business_id=b.id)"
              : ""),
          [id],
        )
      )[0];
      if (!record) throw new ApiError(404, "not_found", "Business not found.");
      return {
        record,
        memberships: await rows(
          c,
          "SELECT m.id,m.role,m.status,u.name,u.id AS user_id FROM be_memberships m JOIN be_users u ON u.id=m.user_id WHERE m.business_id=?",
          [id],
        ),
        history: await rows(
          c,
          "SELECT action,reason,created_at,actor_id FROM be_admin_audit WHERE target_type='business' AND target_id=? ORDER BY created_at DESC LIMIT 50",
          [id],
        ),
      };
    }
    if (q) {
      where.push("(b.name LIKE ? OR bi.namespace LIKE ?)");
      args.push("%" + q + "%", "%" + q + "%");
    }
    if (get("status")) {
      where.push("COALESCE(bi.status,'legacy_review')=?");
      args.push(get("status"));
    }
    return listing(c, url, select, from, where, args, "b.id DESC");
  }
  if (path === "/administration/members") {
    await permit(c, a, "platform.subscribers.view");
    if (testing35)
      where.push(
        "NOT EXISTS(SELECT 1 FROM be_admin_testing_workspaces aw WHERE aw.business_id=m.business_id)",
      );
    if (q) {
      where.push("(u.name LIKE ? OR b.name LIKE ?)");
      args.push("%" + q + "%", "%" + q + "%");
    }
    for (const [key, col] of [
      ["business", "m.business_id"],
      ["role", "m.role"],
      ["status", "m.status"],
    ])
      if (get(key!)) {
        where.push(col + "=?");
        args.push(get(key!));
      }
    return listing(
      c,
      url,
      "SELECT m.id,m.user_id,u.name,m.business_id,b.name AS business_name,m.role,m.status",
      "FROM be_memberships m JOIN be_users u ON u.id=m.user_id JOIN be_businesses b ON b.id=m.business_id",
      where,
      args,
      "m.id DESC",
    );
  }
  if (path === "/administration/security") {
    await permit(c, a, "platform.security.view");
    if (q) {
      where.push("(e.event LIKE ? OR u.name LIKE ?)");
      args.push("%" + q + "%", "%" + q + "%");
    }
    for (const key of ["event", "result"])
      if (get(key)) {
        where.push("e." + key + "=?");
        args.push(get(key));
      }
    for (const [key, op] of [
      ["from", ">="],
      ["to", "<="],
    ])
      if (get(key!)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(get(key!)))
          throw new ApiError(422, "invalid_date", "Invalid date.");
        where.push("e.created_at" + op + "?");
        args.push(get(key!) + (key === "to" ? " 23:59:59" : " 00:00:00"));
      }
    return listing(
      c,
      url,
      "SELECT e.id,e.user_id,u.name,e.business_id,e.event,e.result,e.correlation_id,e.created_at",
      "FROM be_security_events e LEFT JOIN be_users u ON u.id=e.user_id",
      where,
      args,
      "e.created_at DESC,e.id DESC",
    );
  }
  if (
    path === "/administration/audit" ||
    path === "/administration/activities"
  ) {
    await permit(
      c,
      a,
      path.endsWith("activities")
        ? "platform.account.self"
        : "platform.audit.view",
      path.endsWith("activities") ? String(a.platformRole) : "products_admin",
    );
    if (path.endsWith("activities")) {
      where.push("a.actor_id=?");
      args.push(a.userId);
    }
    if (q) {
      where.push("(a.action LIKE ? OR a.reason LIKE ?)");
      args.push("%" + q + "%", "%" + q + "%");
    }
    return listing(
      c,
      url,
      "SELECT a.*,u.name AS actor_name",
      "FROM be_admin_audit a JOIN be_users u ON u.id=a.actor_id",
      where,
      args,
      "a.created_at DESC,a.id DESC",
    );
  }
  if (path === "/administration/notifications") {
    await permit(c, a, "platform.account.self", String(a.platformRole));
    const list = await listing(
      c,
      url,
      "SELECT n.id,n.title,n.body,n.destination,n.read_at,n.created_at",
      "FROM be_admin_notifications n",
      ["n.user_id=?"],
      [a.userId],
      "n.created_at DESC,n.id DESC",
    );
    return {
      ...list,
      unread: Number(
        (
          await rows(
            c,
            "SELECT COUNT(*) AS n FROM be_admin_notifications WHERE user_id=? AND read_at IS NULL",
            [a.userId],
          )
        )[0]?.["n"],
      ),
    };
  }
  if (path === "/administration/legacy") {
    await permit(c, a, "platform.legacy.review");
    if (q) {
      where.push("(u.name LIKE ? OR r.reason LIKE ?)");
      args.push("%" + q + "%", "%" + q + "%");
    }
    const list = await listing(
      c,
      url,
      "SELECT r.user_id,u.name,r.reason,r.created_at,COALESCE(d.status,'pending') AS status,d.reviewer_id,d.reviewed_at",
      "FROM be_identity_review r JOIN be_users u ON u.id=r.user_id LEFT JOIN be_legacy_decisions d ON d.user_id=r.user_id",
      where,
      args,
      "r.user_id DESC",
    );
    for (const r of list.items)
      r["sourceRelationships"] = await rows(
        c,
        "SELECT id,business_id,product_code,role,status FROM be_product_memberships WHERE user_id=?",
        [r["user_id"]],
      );
    return list;
  }
  if (path === "/administration/products/overview") {
    await permit(c, a, "platform.subscribers.view");
    const count = async (sql: string) => {
      if (testing35 && /^FROM be_business(?:es b|_identity bi)\b/.test(sql)) {
        const key = sql.startsWith("FROM be_businesses b")
          ? "b.id"
          : "bi.business_id";
        sql +=
          (sql.includes(" WHERE ") ? " AND " : " WHERE ") +
          "NOT EXISTS(SELECT 1 FROM be_admin_testing_workspaces aw WHERE aw.business_id=" +
          key +
          ")";
      }
      return Number((await rows(c, "SELECT COUNT(*) AS n " + sql))[0]?.["n"]);
    };
    const stats: Record<string, number> = {
      registeredSubscriberIdentities: await count(
        "FROM be_users u WHERE NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)",
      ),
      activeSubscriberIdentities: await count(
        "FROM be_users u WHERE status='active' AND NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)",
      ),
      registeredBusinesses: await count("FROM be_businesses b" + ""),
      activeBusinesses: await count(
        "FROM be_business_identity bi WHERE status='active'" + "",
      ),
      suspendedBusinesses: await count(
        "FROM be_business_identity bi WHERE status='suspended'" + "",
      ),
      suspendedSubscriberAccounts: await count(
        "FROM be_users u WHERE status='suspended' AND NOT EXISTS(SELECT 1 FROM be_platform_roles p WHERE p.user_id=u.id)",
      ),
      pendingInvitations: await count(
        "FROM be_identity_invitations WHERE accepted_at IS NULL AND revoked_at IS NULL AND expires_at>UNIX_TIMESTAMP()",
      ),
      pendingLegacyReviews: await count(
        "FROM be_identity_review r LEFT JOIN be_legacy_decisions d ON d.user_id=r.user_id WHERE d.status IS NULL OR d.status='pending'",
      ),
      catalogueRecords: await count("FROM be_foundation_catalogue"),
      launchedProducts: 0,
    };
    for (const role of ["main_owner", "co_owner", "manager", "staff"])
      stats[role + "Memberships"] = Number(
        (
          await rows(
            c,
            "SELECT COUNT(*) AS n FROM be_memberships m WHERE role=?" + "",
            [role],
          )
        )[0]?.["n"],
      );
    try {
      await permit(c, a, "platform.security.view");
      stats["securityEvents"] = await count("FROM be_security_events");
    } catch (e) {
      if (!(e instanceof ApiError)) throw e;
    }
    return { stats, context };
  }
  if (path === "/administration/invitations") {
    await permit(c, a, "platform.invitations.manage");
    if (q) {
      where.push("(u.name LIKE ? OR i.recipient LIKE ?)");
      args.push("%" + q + "%", "%" + q + "%");
    }
    const list = await listing(
      c,
      url,
      "SELECT i.id,i.user_id,u.name,i.recipient,i.role,i.issuer_id,d.created_at,i.expires_at,i.accepted_at,i.revoked_at,CASE WHEN i.accepted_at IS NOT NULL THEN 'accepted' WHEN i.revoked_at IS NOT NULL THEN 'revoked' WHEN i.expires_at<=UNIX_TIMESTAMP() THEN 'expired' ELSE 'pending' END AS status,o.status AS delivery_status,o.attempts,o.available_at",
      "FROM be_identity_invitations i JOIN be_pending_owners p ON p.user_id=i.user_id JOIN be_users u ON u.id=i.user_id LEFT JOIN be_invitation_delivery d ON d.invitation_id=i.id LEFT JOIN be_security_outbox o ON o.id=d.outbox_id",
      where,
      args,
      "d.created_at DESC,i.id DESC",
    );
    for (const r of list.items) {
      r["delivery_mode"] =
        process.env["MAIL_TRANSPORT"] === "spool" ? "local_capture" : "smtp";
      if (r["delivery_status"] === "expired")
        r["delivery_status"] = "failed_delivery";
      else if (r["delivery_status"] === "pending" && Number(r["attempts"]) > 0)
        r["delivery_status"] = "retry_pending";
    }
    return list;
  }
  throw new ApiError(404, "not_found", "Administrative endpoint unavailable.");
}
