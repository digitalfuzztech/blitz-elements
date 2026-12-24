import type {
  PoolConnection,
  RowDataPacket,
  ResultSetHeader,
} from "mysql2/promise";
import type { configuration } from "./config.ts";
import { provisionAdministrator } from "./provisioning.ts";
import { publishPlan } from "./products.ts";
import { contactEmail } from "./validation.ts";
export async function seedDatabase(
  c: PoolConnection,
  config: ReturnType<typeof configuration>,
) {
  const internal = config.environment["INTERNAL_ADMIN_EMAIL"],
    products = config.environment["PRODUCTS_ADMIN_EMAIL"];
  for (const [name, value] of [
    ["INTERNAL_ADMIN_EMAIL", internal],
    ["PRODUCTS_ADMIN_EMAIL", products],
  ]) {
    try {
      contactEmail(value ?? "");
    } catch {
      throw Error("Invalid or missing server setting: " + name);
    }
  }
  if (internal?.toLowerCase() === products?.toLowerCase())
    throw Error(
      "INTERNAL_ADMIN_EMAIL and PRODUCTS_ADMIN_EMAIL must be distinct.",
    );
  const [lock] = await c.query<RowDataPacket[]>(
    "SELECT GET_LOCK('blitz_database_seed',5) AS acquired",
  );
  if (Number(lock[0]?.["acquired"]) !== 1)
    throw Error("Database seed lock unavailable.");
  try {
    for (const [table, min] of [
      ["be_products", 2],
      ["be_foundation_catalogue", 6],
      ["be_platform_permission_definitions", 1],
      ["be_platform_role_permissions", 1],
      ["be_product_lifecycle", 2],
    ] as const) {
      const [r] = await c.query<RowDataPacket[]>(
        "SELECT COUNT(*) AS n FROM `" + table + "`",
      );
      if (Number(r[0]?.["n"]) < min)
        throw Error(
          "Required migrated catalogue/permission definitions are missing: " +
            table,
        );
    }
    const admins = [];
    for (const [role, key, name] of [
      ["internal_admin", "INTERNAL_ADMIN_EMAIL", "Internal Administrator"],
      ["products_admin", "PRODUCTS_ADMIN_EMAIL", "Products Administrator"],
    ]) {
      const email = contactEmail(config.environment[key!] ?? "");
      admins.push(
        await provisionAdministrator(
          c,
          { role, contactEmail: email, name },
          config.origin,
        ),
      );
    }
    let plansCreated = 0;
    if (config.mode !== "production" && config.developmentCheckout) {
      for (const code of ["task-manager", "whatsapp-ai-chatbot"]) {
        const [existing] = await c.execute<RowDataPacket[]>(
          "SELECT p.id,mp.plan_id,s.active_feature_set_id FROM be_plans p LEFT JOIN be_mock_plan_policy mp ON mp.plan_id=p.id LEFT JOIN be_plan_settings s ON s.plan_id=p.id WHERE p.product_code=? AND (mp.plan_id IS NOT NULL OR p.name='Development test plan') ORDER BY (mp.plan_id IS NOT NULL) DESC,p.id LIMIT 1",
          [code],
        );
        if (existing[0]?.["plan_id"]) continue;
        let id = existing[0]?.["id"];
        if (!id) {
          const [created] = await c.execute<ResultSetHeader>(
            "INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES (?,'Development test plan',10000,'NPR',30,1)",
            [code],
          );
          id = created.insertId;
        }
        const plan = { insertId: id };
        if (!existing[0]?.["active_feature_set_id"])
          await publishPlan(c, String(plan.insertId), {
            availability: "draft",
            intervalUnit: "month",
            intervalCount: 1,
            features: [
              code === "task-manager"
                ? "task_manager.access"
                : "whatsapp.access",
            ],
            limits: { team_members: { state: "limited", value: 5 } },
          });
        await c.execute(
          "UPDATE be_plan_settings SET availability='available' WHERE plan_id=?",
          [plan.insertId],
        );
        await c.execute(
          "INSERT INTO be_mock_plan_policy(plan_id,label,enabled) VALUES (?, ?,1)",
          [plan.insertId, "Development test checkout"],
        );
        plansCreated++;
      }
    }
    return {
      administrators: admins.map((a) => ({
        userId: a["userId"],
        reused: a["reused"] ?? false,
      })),
      plansCreated,
      activation:
        "Invitations queued; recipients establish permanent passwords and enroll MFA. Existing credentials are never reset.",
    };
  } finally {
    await c.query("SELECT RELEASE_LOCK('blitz_database_seed')");
  }
}
