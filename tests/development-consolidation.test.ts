import assert from "node:assert/strict";
import { test } from "node:test";
import { configuration } from "../src/backend/config.ts";
import { phase3Enabled } from "../src/backend/purchase-onboarding.ts";
import { nonChargingCheckout } from "../src/backend/checkout-provider.ts";
import {
  phase3MailMode,
  phase3RecipientAllowed,
} from "../src/backend/phase3-mail-policy.ts";
const base = {
  APP_ENV: "development",
  APP_URL: "http://localhost:3001",
  DB_HOST: "127.0.0.1",
  DB_PORT: "3306",
  DB_NAME: "developer_workspace",
  DB_USERNAME: "scoped_developer",
  DB_PASSWORD: "unit-fixture-only",
  MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
  MAIL_TRANSPORT: "spool",
  CHECKOUT_ENABLED: "1",
  PAYMENT_PROVIDER: "mock",
};
test("ordinary development selects arbitrary database names and ports without OS or XAMPP eligibility", () => {
  for (const DB_NAME of [
    "developer_workspace",
    "another_database",
    "project-local-2026",
  ]) {
    const c = configuration({
      ...base,
      DB_NAME,
      DB_PORT: "3307",
      APP_URL: "http://127.0.0.1:4317",
    });
    assert.equal(c.database, DB_NAME);
    assert.ok(phase3Enabled(c));
    assert.equal(nonChargingCheckout(c).chargesMoney, false);
  }
  assert.equal(
    phase3Enabled(configuration({ ...base, CHECKOUT_ENABLED: "0" })),
    false,
  );
  assert.throws(() =>
    configuration({
      ...base,
      APP_ENV: "production",
      APP_URL: "https://example.com",
    }),
  );
  assert.throws(() =>
    configuration({ ...base, APP_URL: "http://remote.example" }),
  );
});
test("passwordless database access requires an explicit development loopback exception", () => {
  assert.throws(() => configuration({ ...base, DB_PASSWORD: "" }));
  assert.ok(
    configuration({ ...base, DB_PASSWORD: "", DB_ALLOW_EMPTY_PASSWORD: "1" })
      .localDevelopment,
  );
  for (const changed of [
    { DB_HOST: "192.0.2.10" },
    { APP_ENV: "test" },
    {
      APP_ENV: "production",
      APP_URL: "https://example.com",
      CHECKOUT_ENABLED: "0",
      PAYMENT_PROVIDER: "disabled",
    },
  ])
    assert.throws(() =>
      configuration({
        ...base,
        DB_PASSWORD: "",
        DB_ALLOW_EMPTY_PASSWORD: "1",
        ...changed,
      }),
    );
});
test("SMTP accepts valid intended recipients independently of host, database name and recipient lists; tests remain capture-only", () => {
  const smtp = {
    ...base,
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "smtp.example.com",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "sender@example.com",
    MAIL_PASSWORD: "fake-fixture",
    MAIL_FROM: "registration@example.com",
    MAIL_SENDER_CONFIRMED: "1",
  };
  assert.equal(phase3MailMode(smtp), "smtp");
  for (const email of ["new-recipient@example.invalid", "another@example.org"])
    assert.ok(phase3RecipientAllowed(email, smtp));
  assert.equal(phase3RecipientAllowed("invalid", smtp), false);
  assert.equal(phase3MailMode({ ...smtp, APP_ENV: "test" }), null);
  assert.throws(() => configuration({ ...smtp, APP_ENV: "test" }));
  assert.equal(phase3MailMode({ ...smtp, MAIL_TRANSPORT: "spool" }), "spool");
  for (const changed of [
    { MAIL_PASSWORD: "" },
    { MAIL_SENDER_CONFIRMED: "0" },
    { MAIL_PORT: "25" },
    { MAIL_ENCRYPTION: "none" },
  ])
    assert.equal(phase3MailMode({ ...smtp, ...changed }), null);
});
