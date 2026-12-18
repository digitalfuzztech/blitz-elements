import { redirect } from "@tanstack/react-router";
import { routes } from "./routes.ts";
import type { ProductId } from "./product-catalog.ts";

export type BusinessRole = "owner" | "admin" | "manager" | "member" | "viewer";
export type ProductMembership = {
  productId: ProductId;
  businessId: string;
  role: BusinessRole;
};
export type ProductEntitlement = {
  productId: ProductId;
  businessId: string | null;
  status: "active" | "pending" | "expired" | "suspended" | "revoked";
};
export type AccessContext =
  | { status: "unconfigured" }
  | { status: "anonymous" }
  | { status: "platform-staff"; administratorId: string }
  | {
      status: "authenticated";
      userId: string;
      // The future verified adapter returns grants for this central identity.
      entitlements: readonly ProductEntitlement[];
      memberships: readonly ProductMembership[];
      selectedBusinesses: Partial<Record<ProductId, string>>;
    };
export type RouteArea =
  "portal" | "business" | "owner-setup" | "platform-admin";
export type AccessDecision =
  "foundation" | "allow" | "login" | "setup" | "denied";

/** UX policy only. A future verified session adapter supplies context.
 * Every server read/write must independently authorize identity, entitlement,
 * and the exact business/product membership and role.
 * Foundation mode grants no identity, membership, or permissions.
 */
export function getAccessDecision(
  access: AccessContext,
  area: RouteArea,
  productId?: ProductId,
): AccessDecision {
  if (access.status === "unconfigured") return "foundation";
  if (access.status === "anonymous") return "login";
  if (area === "platform-admin")
    return access.status === "platform-staff" ? "allow" : "denied";
  // Staff authority is a separate principal, not a customer product license.
  if (access.status === "platform-staff") return "denied";
  if (area === "portal") return "allow";
  if (!productId) return "denied";
  // Workspace/bundle authority for new modules is a Phase 4 dependency.
  if (productId === "ai-powered-crm" || productId === "all-in-one")
    return "denied";
  const businessId = access.selectedBusinesses[productId];
  const entitled = access.entitlements.some(
    (grant) =>
      grant.productId === productId &&
      grant.status === "active" &&
      grant.businessId === businessId,
  );
  const unassigned = access.entitlements.some(
    (grant) =>
      grant.productId === productId &&
      grant.status === "active" &&
      grant.businessId === null,
  );
  if (!businessId)
    return unassigned ? (area === "owner-setup" ? "allow" : "setup") : "denied";
  if (!entitled) return "denied";
  const membership = access.memberships.find(
    (entry) => entry.productId === productId && entry.businessId === businessId,
  );
  if (!membership) return "denied";
  if (area === "owner-setup")
    return membership.role === "owner" ? "allow" : "denied";
  return "allow";
}

export function guardRoute(
  access: AccessContext,
  area: RouteArea,
  productId?: ProductId,
) {
  const decision = getAccessDecision(access, area, productId);
  if (decision === "login") throw redirect({ to: routes.login });
  if (decision === "setup")
    throw redirect({
      to: productId === "task-manager" ? routes.setup : routes.portal,
    });
  return { accessDecision: decision };
}
