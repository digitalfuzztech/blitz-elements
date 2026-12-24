// Run only against an explicitly prepared private *_test database/account.
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { migrationPlan } from "../src/backend/migrations.ts";
import { verifySchema } from "./verify-native-schema.ts";
import type { RowDataPacket } from "mysql2/promise";

const config = configuration();
assert.ok(config.isolatedTest && /_test$/.test(config.database));
assert.equal(config.environment["MAIL_TRANSPORT"], "spool");
const run = (command: string) =>
  execFileSync(
    process.execPath,
    ["--import", "tsx", "scripts/database.ts", command],
    { env: process.env, stdio: "pipe" },
  );
run("migrate");
run("seed");
const db = database(config),
  c = await db.connection();
try {
  const snapshot = async () => {
    const result: Record<string, string[]> = {};
    for (const table of [
      "be_schema_migrations",
      "be_users",
      "be_platform_roles",
      "be_identity_invitations",
      "be_plans",
      "be_plan_feature_sets",
      "be_mock_plan_policy",
      "be_security_outbox",
    ])
      result[table] = (
        await c.query<RowDataPacket[]>("SELECT * FROM `" + table + "`")
      )[0]
        .map((r) => JSON.stringify(r))
        .sort();
    return result;
  };
  const before = await snapshot();
  run("migrate");
  run("seed");
  assert.deepEqual(
    await snapshot(),
    before,
    "Migration/seed reruns must not rotate credentials, queue invitations again or duplicate plans.",
  );
  const plan = await migrationPlan();
  assert.equal(plan.length, 19);
  await verifySchema(
    c,
    plan.flatMap((p) => p.statements),
  );
  const [roles] = await c.query<RowDataPacket[]>(
    "SELECT r.role,u.status FROM be_platform_roles r JOIN be_users u ON u.id=r.user_id",
  );
  assert.deepEqual(roles.map((r) => r["role"]).sort(), [
    "internal_admin",
    "products_admin",
  ]);
  assert.ok(roles.every((r) => r["status"] === "pending"));
  for (const table of [
    "be_orders",
    "be_payments",
    "be_entitlements",
    "be_businesses",
  ])
    assert.equal(
      Number(
        (
          await c.query<RowDataPacket[]>(
            "SELECT COUNT(*) AS n FROM `" + table + "`",
          )
        )[0][0]?.["n"],
      ),
      0,
    );
  console.log(
    "PASS: " +
      config.database +
      " initializes exclusively through standard commands; all 19 checksums/schema verified; reruns preserve exact records; two secure admin invitations, development plans and no fake commerce/customer records.",
  );
} finally {
  c.release();
  await db.close();
}
