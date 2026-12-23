import test from "node:test";
import assert from "node:assert/strict";
import {
  developmentDeliveryTransport,
  phase3RecipientAllowed,
} from "../src/backend/phase3-mail-policy.ts";
import { migrationPlan, safeStatement } from "../src/backend/migrations.ts";
test("development SMTP authorization does not determine customer checkout eligibility", () => {
  const env = {
    APP_ENV: "test",
    APP_URL: "http://localhost:3197",
    DB_HOST: "127.0.0.1",
    DB_PORT: "3306",
    DB_NAME: "blitz_phase3_final_regression_test",
    BLITZ_PHASE3_TEST_AUTHORIZED: "1",
    BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "1",
    BLITZ_PHASE31_SMTP_RECIPIENTS: "approved@example.invalid",
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "smtp.hostinger.com",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "products@blitzelement.com",
    MAIL_FROM: "registration@blitzelement.com",
    MAIL_REPLY_TO: "products@blitzelement.com",
    MAIL_SENDER_CONFIRMED: "1",
    MAIL_PASSWORD: "controlled-unit-fixture",
  };
  assert.equal(
    phase3RecipientAllowed("unapproved@example.invalid", env),
    false,
  );
  assert.equal(
    developmentDeliveryTransport("unapproved@example.invalid", env),
    "spool",
  );
  assert.equal(
    developmentDeliveryTransport("approved@example.invalid", env),
    "smtp",
  );
  assert.equal(env.BLITZ_PHASE31_SMTP_RECIPIENTS, "approved@example.invalid");
  assert.equal(
    developmentDeliveryTransport("unapproved@example.invalid", {
      ...env,
      APP_ENV: "production",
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
