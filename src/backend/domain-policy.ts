import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { ApiError } from "./http.ts";
import { rows } from "./admin-common.ts";
export function requireRole(role: string, allowed: string[]) {
  if (!allowed.includes(role))
    throw new ApiError(403, "forbidden", "This action is not permitted.");
}
export function effectiveRole(m: RowDataPacket, a: RowDataPacket | null) {
  return a && String(a["owner_membership_id"]) === String(m["id"])
    ? "owner"
    : String(m["role"]);
}
export function invitationRole(actor: string, target: string) {
  requireRole(actor, ["owner", "manager"]);
  if (
    !(
      actor === "owner" ? ["manager", "member", "viewer"] : ["member", "viewer"]
    ).includes(target)
  )
    throw new ApiError(403, "role_escalation", "This role cannot be granted.");
}
export function activeGrant(grant: RowDataPacket, time = Date.now()) {
  return (
    grant["status"] === "active" &&
    Date.parse(String(grant["expires_at"]) + "Z") > time
  );
}
export interface DomainIdentity {
  user(staff?: boolean): Promise<RowDataPacket>;
  audit(
    event: string,
    actor: string,
    business?: string | null,
    product?: string | null,
    resource?: string | null,
  ): Promise<unknown>;
  throttle(
    operation: string,
    identifier?: string,
    maximum?: number,
  ): Promise<void>;
}
export async function verifyDomainUser(
  c: PoolConnection,
  session: { userId: string; version: number; staff: boolean },
  staff = false,
) {
  const user = (
    await rows(
      c,
      "SELECT id,email,name,status,email_verified_at,session_version FROM be_users WHERE id=?",
      [session.userId],
    )
  )[0];
  if (
    !user ||
    user["status"] !== "active" ||
    !user["email_verified_at"] ||
    Number(user["session_version"]) !== session.version
  )
    throw new ApiError(401, "session_expired", "Sign in again.");
  if (
    session.staff !== staff ||
    (staff &&
      !(
        await rows(
          c,
          "SELECT user_id FROM be_platform_administrators WHERE user_id=? AND enabled=1",
          [session.userId],
        )
      ).length)
  )
    throw new ApiError(
      403,
      "forbidden",
      "This account context cannot access this area.",
    );
  return user;
}
