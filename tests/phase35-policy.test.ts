import test from "node:test";
import assert from "node:assert/strict";
import {
  developmentDeliveryTransport,
  phase3RecipientAllowed,
} from "../src/backend/phase3-mail-policy.ts";
import { migrationPlan, safeStatement } from "../src/backend/migrations.ts";
test("transactional delivery follows transport rather than recipient authorization", () => {
  const env = {
    APP_ENV: "development",
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "smtp.example.invalid",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "fixture",
    MAIL_FROM: "fixture@example.invalid",
    MAIL_SENDER_CONFIRMED: "1",
    MAIL_PASSWORD: "fake",
  };
  assert.equal(
    developmentDeliveryTransport("unknown@example.invalid", env),
    "smtp",
  );
  assert.equal(
    developmentDeliveryTransport("unknown@example.invalid", {
      ...env,
      MAIL_TRANSPORT: "spool",
    }),
    "spool",
  );
  assert.equal(
    developmentDeliveryTransport("unknown@example.invalid", {
      ...env,
      APP_ENV: "test",
    }),
    null,
  );
});
test("only the exact reviewed forward funding extension is permitted, never destructive ALTER", async () => {
  const migration = (await migrationPlan()).find(
    (p) => p.version === "018_admin_testing_and_complimentary_access.sql",
  )!;
  const alter = migration.statements.find((s) => s.startsWith("ALTER "))!;
  assert.ok(alter);
  assert.equal(safeStatement(alter), true);
  assert.equal(safeStatement(alter + ", DROP COLUMN credential_hash"), false);
  assert.equal(
    safeStatement("ALTER TABLE be_users DROP COLUMN password_hash"),
    false,
  );
});
