import type { PoolConnection } from "mysql2/promise";
import { rows } from "./admin-common.ts";
import { product, productContract } from "./products.ts";
import { ApiError } from "./http.ts";
import {
  phase35Ready,
  adminTestingScope,
  complimentaryAccess,
  availableProducts,
} from "./access-grants.ts";
export async function evaluateFeature(
  c: PoolConnection,
  user: string,
  business: string,
  feature: string,
  operation = "read",
) {
  const testingAdmin = await adminTestingScope(c, user, business);
  const featureDefinition = (
    await rows(c, "SELECT * FROM be_features WHERE code=?", [feature])
  )[0];
  const comp = featureDefinition
    ? await complimentaryAccess(
        c,
        user,
        business,
        String(featureDefinition["module_product"]),
      )
    : undefined;
  if (testingAdmin || comp) {
    if (!["read", "write"].includes(operation))
      throw new ApiError(422, "invalid_operation", "Use read or write.");
    const ready =
      featureDefinition && featureDefinition["implementation"] === "available";
    const testingProduct =
      testingAdmin && featureDefinition
        ? (await availableProducts(c)).filter(
            (p) => p["code"] === featureDefinition["module_product"],
          )
        : [];
    return {
      feature,
      businessId: business,
      eligible: !!ready && (!!comp || testingProduct.length > 0),
      operational: false,
      reason: "technical_release_blocked",
      limits: Object.fromEntries(
        productContract.limits.map((code) => [
          code,
          { state: "unconfigured", value: null },
        ]),
      ) as Record<string, { state: string; value: string | null }>,
      grantKind: comp ? "complimentary" : "internal_testing",
      expiresAt: comp?.["expires_at"] ?? null,
    };
  }
  if (
    !(
      await rows(
        c,
        "SELECT m.id FROM be_product_memberships m JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code WHERE m.user_id=? AND m.business_id=? AND m.status='active'",
        [user, business],
      )
    ).length
  )
    throw new ApiError(
      403,
      "business_access_denied",
      "Active business membership is required.",
    );
  if (!["read", "write"].includes(operation))
    throw new ApiError(422, "invalid_operation", "Use read or write.");
  type Limit = { state: string; value: string | null };
  const limits: Record<string, Limit> = Object.fromEntries(
    productContract.limits.map((code) => [
      code,
      { state: "unconfigured", value: null },
    ]),
  );
  let result = {
    feature,
    businessId: business,
    eligible: false,
    operational: false,
    reason: "not_entitled",
    limits,
  };
  const definition = (
    await rows(c, "SELECT * FROM be_features WHERE code=?", [feature])
  )[0];
  if (!definition) return { ...result, reason: "unknown_feature" };
  const module = await product(c, String(definition["module_product"]));
  if (definition["implementation"] === "disabled" || !module["enabled"])
    return { ...result, reason: "disabled" };
  const sources = await rows(
    c,
    "SELECT e.*,m.role,m.id AS membership_id,bp.owner_membership_id,s.feature_set_id FROM be_entitlements e JOIN be_products p ON p.code=e.product_code JOIN be_product_lifecycle l ON l.product_code=p.code JOIN be_product_memberships m ON m.business_id=e.business_id AND m.product_code=e.product_code AND m.user_id=? JOIN be_business_products bp ON bp.business_id=m.business_id AND bp.product_code=m.product_code LEFT JOIN be_entitlement_feature_sets s ON s.entitlement_id=e.id WHERE e.business_id=? AND m.status='active' AND e.status='active' AND e.expires_at>UTC_TIMESTAMP() AND p.enabled=1 AND l.lifecycle<>'disabled'",
    [user, business],
  );
  const contributors: typeof sources = [];
  let authorized = false;
  for (const source of sources) {
    if (
      !(
        await rows(
          c,
          "SELECT product_code FROM be_product_features WHERE product_code=? AND feature_code=?",
          [source["product_code"], feature],
        )
      ).length
    )
      continue;
    if (source["feature_set_id"]) {
      if (
        !(
          await rows(
            c,
            "SELECT fs.id FROM be_plan_feature_sets fs JOIN be_orders o ON o.plan_id=fs.plan_id WHERE fs.id=? AND fs.status='published' AND o.id=? AND o.product_code=?",
            [
              source["feature_set_id"],
              source["order_id"],
              source["product_code"],
            ],
          )
        ).length ||
        !(
          await rows(
            c,
            "SELECT feature_code FROM be_plan_features WHERE feature_set_id=? AND feature_code=?",
            [source["feature_set_id"], feature],
          )
        ).length
      )
        continue;
    } else {
      if (
        !["task-manager", "whatsapp-ai-chatbot"].includes(
          String(source["product_code"]),
        )
      )
        continue;
      if (
        source["order_id"] &&
        (
          await rows(
            c,
            "SELECT order_id FROM be_order_feature_sets WHERE order_id=?",
            [source["order_id"]],
          )
        ).length
      )
        continue;
    }
    contributors.push(source);
    const role =
      String(source["membership_id"]) === String(source["owner_membership_id"])
        ? "owner"
        : String(source["role"]);
    if (
      source["product_code"] !== "all-in-one" &&
      (operation === "read"
        ? ["owner", "manager", "member", "viewer"]
        : ["owner", "manager", "member"]
      ).includes(role)
    )
      authorized = true;
  }
  if (!contributors.length) return result;
  result = { ...result, eligible: true };
  for (const code of productContract.limits) {
    const values: Limit[] = [];
    for (const source of contributors) {
      const limit = source["feature_set_id"]
        ? (
            await rows(
              c,
              "SELECT limit_state AS state,limit_value AS value FROM be_plan_limits WHERE feature_set_id=? AND limit_code=?",
              [source["feature_set_id"], code],
            )
          )[0]
        : null;
      values.push(
        limit
          ? {
              state: String(limit["state"]),
              value: limit["value"] === null ? null : String(limit["value"]),
            }
          : { state: "unconfigured", value: null },
      );
    }
    limits[code] =
      values.length === 1 ? values[0]! : { state: "conflict", value: null };
  }
  // The current catalogue always returns operational=false; no persisted flag can launch a feature.
  return {
    ...result,
    operational: false,
    reason: !authorized ? "membership_authority_required" : "not_implemented",
  };
}
export async function requireFeature(
  c: PoolConnection,
  user: string,
  business: string,
  feature: string,
  operation = "read",
  limit?: string,
) {
  const result = await evaluateFeature(c, user, business, feature, operation);
  if (!result.operational)
    throw new ApiError(
      403,
      "feature_unavailable",
      "This feature is not available for this operation.",
    );
  if (
    limit &&
    (!result.limits[limit] ||
      !["limited", "unlimited"].includes(result.limits[limit]!.state) ||
      (result.limits[limit]!.state === "limited" &&
        Number(result.limits[limit]!.value) === 0))
  )
    throw new ApiError(
      403,
      "limit_unconfigured",
      "A configured unambiguous limit is required.",
    );
  return result;
}
export async function featureSummary(
  c: PoolConnection,
  user: string,
  business: string,
) {
  const features = [];
  for (const r of await rows(c, "SELECT code FROM be_features ORDER BY code"))
    features.push(await evaluateFeature(c, user, business, String(r["code"])));
  return { businessId: business, features };
}
