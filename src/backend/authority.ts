import type { PoolConnection } from "mysql2/promise";
import { rows } from "./admin-common.ts";
import { digest } from "./crypto.ts";
export async function authorityFingerprint(
  c: PoolConnection,
  user: string,
  role: string,
  platform: string | null,
) {
  const permissions = platform
    ? await rows(
        c,
        "SELECT permission FROM be_platform_role_permissions WHERE role=? ORDER BY permission",
        [platform],
      )
    : [];
  const overrides = platform
    ? await rows(
        c,
        "SELECT permission,allowed FROM be_platform_permission_overrides WHERE user_id=? ORDER BY permission",
        [user],
      )
    : [];
  return digest(JSON.stringify({ role, permissions, overrides }));
}
