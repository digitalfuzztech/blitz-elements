import type { PoolConnection } from "mysql2/promise";
import { rows, permit } from "./admin-common.ts";
export async function phase35Ready(c: PoolConnection) {
  const [table] = await rows(
    c,
    "SELECT COUNT(*) AS n FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='be_complimentary_grants'",
  );
  return (
    Number(table?.["n"]) === 1 &&
    !!(
      await rows(
        c,
        "SELECT version FROM be_schema_migrations WHERE version='018_admin_testing_and_complimentary_access.sql' AND completed_at IS NOT NULL",
      )
    ).length
  );
}
export async function availableProducts(c: PoolConnection) {
  return rows(
    c,
    "SELECT p.code,p.name,l.lifecycle,l.operational FROM be_products p JOIN be_product_lifecycle l ON l.product_code=p.code LEFT JOIN be_foundation_catalogue fc ON fc.product_id=p.code WHERE p.enabled=1 AND l.lifecycle='available' AND (fc.lifecycle IS NULL OR fc.lifecycle<>'disabled') ORDER BY p.name",
  );
}
export async function adminTestingScope(
  c: PoolConnection,
  user: string,
  business: string,
) {
  if (!(await phase35Ready(c))) return undefined;
  try {
    await permit(
      c,
      { userId: user, platformRole: "products_admin" },
      "platform.testing.manage",
    );
  } catch {
    return undefined;
  }
  return (
    await rows(
      c,
      "SELECT w.*,b.name,bi.status AS business_status FROM be_admin_testing_workspaces w JOIN be_users u ON u.id=w.admin_user_id JOIN be_platform_roles r ON r.user_id=u.id AND r.role='products_admin' AND r.enabled=1 JOIN be_mfa mf ON mf.user_id=u.id AND mf.verified_at IS NOT NULL JOIN be_businesses b ON b.id=w.business_id JOIN be_business_identity bi ON bi.business_id=b.id WHERE w.admin_user_id=? AND w.business_id=? AND w.status='active' AND u.status='active' AND bi.status='active'",
      [user, business],
    )
  )[0];
}
export async function complimentaryAccess(
  c: PoolConnection,
  user: string,
  business: string,
  product: string,
) {
  if (!(await phase35Ready(c))) return undefined;
  const member = (
    await rows(
      c,
      "SELECT m.role FROM be_memberships m JOIN be_users u ON u.id=m.user_id WHERE m.user_id=? AND m.business_id=? AND m.status='active' AND u.status='active'",
      [user, business],
    )
  )[0];
  if (!member) return undefined;
  if (
    !["main_owner", "co_owner"].includes(String(member["role"])) &&
    !(
      await rows(
        c,
        "SELECT id FROM be_product_memberships WHERE user_id=? AND business_id=? AND product_code=? AND status='active'",
        [user, business, product],
      )
    ).length
  )
    return undefined;
  return (
    await rows(
      c,
      "SELECT g.id,g.scope,g.expires_at,'complimentary' AS grant_kind FROM be_complimentary_grants g JOIN be_users u ON u.id=g.user_id JOIN be_memberships m ON m.user_id=? AND m.business_id=g.business_id AND m.status='active' JOIN be_business_identity bi ON bi.business_id=m.business_id JOIN be_products p ON p.code=? AND p.enabled=1 JOIN be_product_lifecycle l ON l.product_code=p.code AND l.lifecycle='available' LEFT JOIN be_foundation_catalogue fc ON fc.product_id=p.code WHERE g.business_id=? AND g.status='active' AND u.status='active' AND bi.status='active' AND (g.expires_at IS NULL OR g.expires_at>UTC_TIMESTAMP()) AND (fc.lifecycle IS NULL OR fc.lifecycle<>'disabled') AND (g.scope='future' OR EXISTS(SELECT 1 FROM be_complimentary_products gp WHERE gp.grant_id=g.id AND gp.product_code=p.code)) ORDER BY g.created_at DESC LIMIT 1",
      [user, product, business],
    )
  )[0];
}
