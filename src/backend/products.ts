import type {
  PoolConnection,
  ResultSetHeader,
  RowDataPacket,
} from "mysql2/promise";
import contract from "../../backend/resources/product-catalog.json" with { type: "json" };
import { ApiError } from "./http.ts";
import { rows, transaction } from "./admin-common.ts";
export const productContract = contract;
export function purchasablePlan(_id: string): never {
  throw new ApiError(503, "not_launched", "Purchases are not available.");
}
export async function product(
  c: PoolConnection,
  code: string,
): Promise<
  RowDataPacket & {
    operational: boolean;
    purchasable: boolean;
    lifecycle: string;
  }
> {
  if (!contract.products.some((p) => p.id === code))
    throw new ApiError(404, "unknown_product", "Unknown product.");
  const r = (
    await rows(
      c,
      "SELECT p.code,l.display_name AS name,p.description,p.enabled,l.lifecycle,l.operational FROM be_products p JOIN be_product_lifecycle l ON l.product_code=p.code WHERE p.code=?",
      [code],
    )
  )[0];
  if (!r)
    throw new ApiError(
      503,
      "catalog_unavailable",
      "Product configuration is unavailable.",
    );
  return { ...r, operational: false, purchasable: false, lifecycle: "planned" };
}
export async function catalogue(c: PoolConnection) {
  return {
    products: await Promise.all(contract.products.map((p) => product(c, p.id))),
    plans: [],
  };
}
export async function publishPlan(
  c: PoolConnection,
  id: string,
  data: Record<string, unknown>,
) {
  const features = data["features"],
    limits = data["limits"] ?? {},
    unit = data["intervalUnit"] ?? "custom",
    count = data["intervalCount"] ?? null,
    availability = data["availability"] ?? "draft";
  if (
    !Array.isArray(features) ||
    new Set(features).size !== features.length ||
    !limits ||
    typeof limits !== "object" ||
    Array.isArray(limits) ||
    !["day", "month", "year", "custom"].includes(String(unit)) ||
    (unit !== "custom"
      ? typeof count !== "number" || !Number.isInteger(count) || count < 1
      : count !== null) ||
    !["draft", "available", "disabled"].includes(String(availability))
  )
    throw new ApiError(
      422,
      "invalid_plan_configuration",
      "Invalid plan definition.",
    );
  return transaction(c, async () => {
    const p = (
      await rows(c, "SELECT * FROM be_plans WHERE id=? FOR UPDATE", [id])
    )[0];
    if (!p) throw new ApiError(404, "not_found", "Plan not found.");
    if (availability === "available")
      throw new ApiError(
        422,
        "product_unavailable",
        "This product cannot be sold.",
      );
    for (const feature of features) {
      if (
        typeof feature !== "string" ||
        !(
          await rows(
            c,
            "SELECT feature_code FROM be_product_features WHERE product_code=? AND feature_code=?",
            [p["product_code"], feature],
          )
        ).length
      )
        throw new ApiError(
          422,
          "invalid_feature",
          "Feature does not belong to this product.",
        );
    }
    const definitions = Object.entries(limits).map(([code, raw]) => {
      if (
        !contract.limits.includes(code) ||
        !raw ||
        typeof raw !== "object" ||
        !("state" in raw) ||
        !["unconfigured", "disabled", "limited", "unlimited"].includes(
          String(raw.state),
        )
      )
        throw new ApiError(
          422,
          "invalid_limit",
          "Invalid limit configuration.",
        );
      const value = "value" in raw ? raw.value : null;
      if (
        raw.state === "limited"
          ? typeof value !== "number" || !Number.isInteger(value) || value < 0
          : value !== null
      )
        throw new ApiError(
          422,
          "invalid_limit",
          "Invalid limit configuration.",
        );
      return { code, state: String(raw.state), value: value as number | null };
    });
    const version =
      Number(
        (
          await rows(
            c,
            "SELECT MAX(version_number) AS v FROM be_plan_feature_sets WHERE plan_id=?",
            [id],
          )
        )[0]?.["v"],
      ) + 1;
    const [inserted] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_plan_feature_sets(plan_id,version_number,status) VALUES (?,?,'published')",
      [id, version],
    );
    const set = String(inserted.insertId);
    for (const feature of features)
      await c.execute(
        "INSERT INTO be_plan_features(feature_set_id,feature_code) VALUES (?,?)",
        [set, feature],
      );
    for (const limit of definitions)
      await c.execute(
        "INSERT INTO be_plan_limits(feature_set_id,limit_code,limit_state,limit_value) VALUES (?,?,?,?)",
        [set, limit.code, limit.state, limit.value],
      );
    await c.execute(
      "INSERT INTO be_plan_settings(plan_id,availability,interval_unit,interval_count,active_feature_set_id) VALUES (?,?,?,?,?) ON DUPLICATE KEY UPDATE availability=VALUES(availability),interval_unit=VALUES(interval_unit),interval_count=VALUES(interval_count),active_feature_set_id=VALUES(active_feature_set_id)",
      [id, String(availability), String(unit), count as number | null, set],
    );
    await c.execute(
      "INSERT INTO be_audit_events(event,product_code,resource_id) VALUES ('plan_definition_cli_published',?,?)",
      [p["product_code"], id],
    );
    return set;
  });
}
