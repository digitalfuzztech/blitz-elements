import assert from "node:assert/strict";
import { test } from "node:test";
import { execFileSync } from "node:child_process";
import { configuration } from "../src/backend/config.ts";
import { phase3Enabled } from "../src/backend/purchase-onboarding.ts";
import { nonChargingCheckout } from "../src/backend/checkout-provider.ts";
import {
  phase3MailMode,
  phase3RecipientAllowed,
  developmentDeliveryTransport,
} from "../src/backend/phase3-mail-policy.ts";
const local = {
  APP_ENV: "development",
  APP_URL: "http://localhost:3001",
  DB_NAME: "blitz-new-dev-testing",
  DB_HOST: "127.0.0.1",
  DB_PORT: "3306",
  DB_USERNAME: "root",
  DB_PASSWORD: "",
  BLITZ_FOUNDATION_LOCAL: "1",
  FOUNDATION_LOCAL_XAMPP: "1",
  BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED: "1",
  MAIL_TRANSPORT: "spool",
};
test("ordinary development rejects inherited isolated profile selection before opening a listener", () => {
  assert.throws(
    () =>
      execFileSync(process.execPath, ["scripts/dev-server.mjs"], {
        env: {
          ...process.env,
          APP_ENV: "test",
          BLITZ_TEST_CONFIG_FILE: "stale-private-profile",
          BLITZ_DEV_ISOLATED_AUTHORIZED: "",
        },
        stdio: "pipe",
        timeout: 5000,
      }),
    (error) => {
      const output = (error as { stderr?: Buffer }).stderr?.toString() ?? "";
      return output.includes(
        "Isolated development selection requires explicit",
      );
    },
  );
});
test("persistent development commerce requires its explicit local boundary and cannot use fixture/root authorization", () => {
  if (process.platform !== "win32") {
    assert.throws(() => configuration(local));
    return;
  }
  const config = configuration(local);
  assert.ok(config.developmentCheckout && phase3Enabled(config, local));
  assert.equal(nonChargingCheckout(config).chargesMoney, false);
  for (const changed of [
    { APP_ENV: "production" },
    { APP_URL: "https://blitzelement.com" },
    { DB_NAME: "blitz_phase3_test" },
    { DB_HOST: "192.0.2.1" },
    { BLITZ_PHASE3_TEST_AUTHORIZED: "1" },
    { BLITZ_TEST_CONFIG_FILE: "fixture" },
  ])
    assert.throws(() => configuration({ ...local, ...changed }));
  const ordinary = configuration({
    ...local,
    BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED: "0",
  });
  assert.equal(phase3Enabled(ordinary, local), false);
  assert.throws(() => nonChargingCheckout(ordinary));
});
test("persistent live development mail is private, finite, and recipient restricted", () => {
  const smtp = {
    ...local,
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "smtp.hostinger.com",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "products@blitzelement.com",
    MAIL_FROM: "registration@blitzelement.com",
    MAIL_REPLY_TO: "products@blitzelement.com",
    MAIL_PASSWORD: "non-secret-fixture",
    MAIL_SENDER_CONFIRMED: "1",
    BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "1",
    BLITZ_PHASE31_SMTP_RECIPIENTS: "approved@example.invalid",
  };
  if (process.platform !== "win32") {
    assert.equal(phase3MailMode(smtp), null);
    return;
  }
  assert.equal(phase3MailMode(smtp), "smtp");
  assert.equal(
    developmentDeliveryTransport("approved@example.invalid", smtp),
    "smtp",
  );
  assert.equal(
    developmentDeliveryTransport("arbitrary@example.invalid", smtp),
    "spool",
  );
  assert.ok(phase3RecipientAllowed("approved@example.invalid", smtp));
  assert.equal(
    phase3RecipientAllowed("arbitrary@example.invalid", smtp),
    false,
  );
  for (const changed of [
    { APP_ENV: "production" },
    { BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "0" },
    { BLITZ_PHASE31_SMTP_RECIPIENTS: "" },
    { MAIL_PASSWORD: "" },
  ])
    assert.equal(phase3MailMode({ ...smtp, ...changed }), null);
});
