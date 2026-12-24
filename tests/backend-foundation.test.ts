import assert from "node:assert/strict";
import { test } from "node:test";
import { configuration } from "../src/backend/config.ts";
import { migrationPlan, safeStatement } from "../src/backend/migrations.ts";

const values = {
  APP_ENV: "test",
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  MAIL_TRANSPORT: "spool",
  CHECKOUT_ENABLED: "1",
  PAYMENT_PROVIDER: "mock",
  APP_URL: "http://localhost:3001",
  DB_NAME: "blitz_elements_test",
  DB_USERNAME: "blitz_test",
  DB_PASSWORD: "fixture-only",
};
test("configuration preserves aliases and rejects ambiguous database settings", () => {
  assert.equal(configuration(values).database, "blitz_elements_test");
  assert.throws(() => configuration({ ...values, DB_DATABASE: "different" }));
  assert.throws(() =>
    configuration({
      ...values,
      DATABASE_URL: "mysql://other:pass@localhost/other",
    }),
  );
  assert.throws(() => configuration({ ...values, DB_PASSWORD: "" }));
  assert.throws(() => configuration({ ...values, APP_ENV: "production" }));
  assert.throws(() => configuration({ ...values, DB_PORT: "3306junk" }));
});
test("all existing SQL statements retain the PHP safety policy", async () => {
  const plan = await migrationPlan();
  assert.equal(plan.length, 19);
  assert.equal(plan[0]?.version, "001_platform.sql");
  for (const migration of plan) {
    assert.match(migration.checksum, /^[a-f0-9]{64}$/);
    assert.ok(migration.statements.length);
    for (const statement of migration.statements)
      assert.ok(safeStatement(statement), migration.version);
  }
  for (const statement of [
    "DROP TABLE be_users",
    "TRUNCATE TABLE be_users",
    "DELETE FROM be_users",
    "ALTER TABLE be_users ADD x INT",
  ])
    assert.equal(safeStatement(statement), false);
});
