import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { ApiError } from "./http.ts";
import { randomHex } from "./crypto.ts";
import { randomInt } from "node:crypto";
export type Actor = { userId: string; platformRole: unknown };
export type Values = (string | number | null)[];
export const rows = async (
  c: PoolConnection,
  sql: string,
  args: Values = [],
) => {
  const [r] = await c.execute<RowDataPacket[]>(sql, args);
  return r;
};
export async function permit(
  c: PoolConnection,
  a: Actor,
  permission: string,
  role = "products_admin",
) {
  if (a.platformRole !== role)
    throw new ApiError(
      403,
      "forbidden",
      "Your administrative role does not permit this action.",
    );
  const override = (
    await rows(
      c,
      "SELECT allowed FROM be_platform_permission_overrides WHERE user_id=? AND permission=?",
      [a.userId, permission],
    )
  )[0];
  if (
    override
      ? Number(override["allowed"]) !== 1
      : !(
          await rows(
            c,
            "SELECT permission FROM be_platform_role_permissions WHERE role=? AND permission=?",
            [role, permission],
          )
        ).length
  )
    throw new ApiError(403, "forbidden", "This permission is not assigned.");
}
export function text(
  data: Record<string, unknown>,
  key: string,
  max: number,
  required = true,
) {
  const v = data[key] ?? "";
  if (
    typeof v !== "string" ||
    [...v.trim()].length > max ||
    (required && !v.trim())
  )
    throw new ApiError(
      422,
      "validation_failed",
      "Check the submitted fields.",
      { [key]: "Invalid value." },
    );
  return v.trim();
}
export async function transaction<T>(c: PoolConnection, fn: () => Promise<T>) {
  await c.beginTransaction();
  try {
    const value = await fn();
    await c.commit();
    return value;
  } catch (e) {
    await c.rollback();
    throw e;
  }
}
export async function retryTransaction<T>(
  c: PoolConnection,
  work: () => Promise<T>,
  attempts = 5,
): Promise<T> {
  for (let attempt = 0; ; attempt++) {
    try {
      return await transaction(c, work);
    } catch (error) {
      if (
        attempt >= attempts - 1 ||
        !(error instanceof Error) ||
        !("errno" in error) ||
        ![1205, 1213].includes(Number(error.errno))
      )
        throw error;
      await new Promise((resolve) => setTimeout(resolve, randomInt(10, 51)));
    }
  }
}
export async function audit(
  c: PoolConnection,
  a: Actor,
  correlation: string,
  action: string,
  type: string,
  id: string,
  reason: string,
  before: object = {},
  after: object = {},
  business: string | null = null,
  outcome = "success",
) {
  await c.execute(
    "INSERT INTO be_admin_audit(id,actor_id,actor_role,action,target_type,target_id,business_id,reason,before_summary,after_summary,outcome,correlation_id) VALUES (?,?,?,?,?,?,?,?,?,?,?,?)",
    [
      randomHex(16),
      a.userId,
      String(a.platformRole),
      action,
      type,
      id,
      business,
      reason,
      JSON.stringify(before),
      JSON.stringify(after),
      outcome,
      correlation,
    ],
  );
}
export async function alert(c: PoolConnection, title: string, body: string) {
  for (const r of await rows(
    c,
    "SELECT user_id FROM be_platform_roles WHERE role='products_admin' AND enabled=1",
  ))
    await c.execute(
      "INSERT INTO be_admin_notifications(id,user_id,title,body,destination) VALUES (?,?,?,?,?)",
      [
        randomHex(16),
        r["user_id"],
        title,
        body,
        "/admin/products/notifications",
      ],
    );
}
export function filters(url: URL) {
  const get = (key: string, max = 80) => {
    const v = url.searchParams.get(key) ?? "";
    if (Buffer.byteLength(v) > max)
      throw new ApiError(422, "invalid_filter", "Invalid filter.");
    return v;
  };
  const page = Number(get("page") || 1);
  if (!Number.isInteger(page) || page < 1 || page > 100000)
    throw new ApiError(422, "invalid_page", "Invalid page.");
  return { page, q: get("q", 120).trim(), get };
}
export async function listing(
  c: PoolConnection,
  url: URL,
  select: string,
  from: string,
  where: string[],
  args: Values,
  order = "u.id DESC",
) {
  const { page } = filters(url),
    condition = where.length ? " WHERE " + where.join(" AND ") : "";
  return {
    items: await rows(
      c,
      select +
        " " +
        from +
        condition +
        " ORDER BY " +
        order +
        " LIMIT 20 OFFSET " +
        (page - 1) * 20,
      args,
    ),
    page,
    pageSize: 20,
    total: Number(
      (await rows(c, "SELECT COUNT(*) AS n " + from + condition, args))[0]?.[
        "n"
      ],
    ),
  };
}
