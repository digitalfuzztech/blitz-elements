import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { adminReads } from "./admin-reads.ts";

export async function administrationRead(
  c: PoolConnection,
  path: string,
  actor: { userId: string; platformRole: unknown },
  context: object,
  production: boolean,
  url: URL = new URL("http://localhost/"),
) {
  const all = async (sql: string, args: (string | number)[] = []) => {
    const [r] = await c.execute<RowDataPacket[]>(sql, args);
    return r;
  };
  const permit = async (
    permission: string,
    role = String(actor.platformRole),
  ) => {
    if (
      !["internal_admin", "products_admin"].includes(role) ||
      actor.platformRole !== role
    )
      throw Object.assign(
        new Error("Your administrative role does not permit this action."),
        { status: 403, code: "forbidden" },
      );
    const override = (
      await all(
        "SELECT allowed FROM be_platform_permission_overrides WHERE user_id=? AND permission=?",
        [actor.userId, permission],
      )
    )[0];
    if (
      override
        ? Number(override["allowed"]) !== 1
        : !(
            await all(
              "SELECT permission FROM be_platform_role_permissions WHERE role=? AND permission=?",
              [role, permission],
            )
          ).length
    )
      throw Object.assign(new Error("This permission is not assigned."), {
        status: 403,
        code: "forbidden",
      });
  };
  await permit("platform.account.self");
  if (path === "/administration/bootstrap") {
    const permissions = await all(
      "SELECT p.permission FROM be_platform_role_permissions p LEFT JOIN be_platform_permission_overrides o ON o.user_id=? AND o.permission=p.permission WHERE p.role=? AND (o.allowed IS NULL OR o.allowed=1)",
      [actor.userId, String(actor.platformRole)],
    );
    const unread = (
      await all(
        "SELECT COUNT(*) AS n FROM be_admin_notifications WHERE user_id=? AND read_at IS NULL",
        [actor.userId],
      )
    )[0];
    return {
      context,
      permissions: permissions.map((r) => r["permission"]),
      unread: Number(unread?.["n"]),
      databaseEnvironment: production ? "production" : "local development",
    };
  }
  if (path === "/administration/profile")
    return {
      context,
      profile: (
        await all(
          "SELECT u.name,u.created_at,c.email,c.phone,c.verified_at FROM be_users u JOIN be_contacts c ON c.user_id=u.id WHERE u.id=?",
          [actor.userId],
        )
      )[0],
    };
  if (path === "/administration/catalogue") {
    await permit("platform.catalogue.manage", "products_admin");
    return {
      total: 6,
      items: (
        await all(
          "SELECT * FROM be_foundation_catalogue ORDER BY display_order,product_id",
        )
      ).map((r) => ({ ...r, operational: false, purchasable: false })),
    };
  }
  if (path === "/administration/internal/overview") {
    await permit("platform.internal.view", "internal_admin");
    return {
      context,
      createdAt: (
        await all("SELECT created_at FROM be_users WHERE id=?", [actor.userId])
      )[0]?.["created_at"],
      sessions: await all(
        "SELECT id,browser,stage,created_at,last_seen,expires_at FROM be_auth_sessions WHERE user_id=? AND revoked_at IS NULL AND expires_at>? ORDER BY created_at DESC LIMIT 100",
        [actor.userId, Math.floor(Date.now() / 1000)],
      ),
      events: await all(
        "SELECT id,event,result,created_at FROM be_security_events WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 50",
        [actor.userId],
      ),
      notifications: await all(
        "SELECT id,title,body,destination,read_at,created_at FROM be_admin_notifications WHERE user_id=? ORDER BY created_at DESC,id DESC LIMIT 20",
        [actor.userId],
      ),
    };
  }
  return adminReads(c, path, actor, url, context);
}
