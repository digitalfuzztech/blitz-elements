import { test } from "node:test";
import assert from "node:assert/strict";
import { PNG } from "pngjs";
import { configuration } from "../src/backend/config.ts";
import { mailTemplate } from "../src/backend/mail.ts";
import {
  phase3Enabled,
  onboardingPassword,
  normalizeLogo,
} from "../src/backend/purchase-onboarding.ts";
const config = {
  ...configuration({
    APP_ENV: "test",
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    MAIL_TRANSPORT: "spool",
    CHECKOUT_ENABLED: "1",
    PAYMENT_PROVIDER: "mock",
    APP_URL: "http://localhost:3001",
    DB_NAME: "blitz_phase3_test",
    DB_HOST: "127.0.0.1",
    DB_USERNAME: "fixture",
    DB_PASSWORD: "fixture",
  }),
  isolatedTest: true,
};
const env = {
  BLITZ_PHASE3_TEST_AUTHORIZED: "1",
  BLITZ_PHASE3_MOCK_ENABLED: "1",
  MAIL_TRANSPORT: "spool",
};
test("registration actions stay on the application origin even when customer text contains hostile URLs", () => {
  const html = mailTemplate(
    "Blitz Elements development registration",
    "Hello https://evil.example/steal\n<script>unsafe</script>\nVerify: http://localhost:3001/purchase/verify#token=fixture",
    "http://localhost:3001",
  ).html;
  assert.ok(
    html.includes('href="http://localhost:3001/purchase/verify#token=fixture"'),
  );
  assert.ok(!html.includes('href="https://evil.example'));
  assert.ok(!html.includes("<script>"));
});
test("mock checkout requires an explicit non-production configuration and ignores request flags", () => {
  assert.ok(phase3Enabled(config, {}));
  assert.equal(phase3Enabled({ ...config, production: true }), false);
  assert.equal(phase3Enabled({ ...config, developmentCheckout: false }), false);
  assert.throws(() =>
    configuration({
      ...config.environment,
      APP_ENV: "production",
      APP_URL: "https://example.com",
    }),
  );
});

test("onboarding permanent passwords require composition, bounds and matching confirmation", () => {
  const good = "Correct-123-Unicode-नमस्ते!";
  assert.ok(
    onboardingPassword({ password: good, passwordConfirmation: good }) === good,
  );
  for (const p of [
    "shortA1!",
    "A1!aने",
    "onlylowercase123!",
    "ONLYUPPERCASE123!",
    "NoDigitsAllowed!",
    "NoSymbolsHere123",
    "UnicodeLettersäAA123",
    "A1!" + "a".repeat(1025),
  ])
    assert.throws(() =>
      onboardingPassword({ password: p, passwordConfirmation: p }),
    );
  assert.throws(() => onboardingPassword({ password: good }));
  assert.throws(() =>
    onboardingPassword({ password: good, passwordConfirmation: "different" }),
  );
});
test("private logo decoding rejects active content, mismatched formats and oversized dimensions", () => {
  const png = PNG.sync.write(new PNG({ width: 8, height: 8 }));
  assert.ok(
    normalizeLogo("data:image/png;base64," + png.toString("base64")).length > 0,
  );
  for (const v of [
    "../../shell.php",
    "https://example.invalid/logo.png",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/png;base64," + Buffer.from("<?php echo 1;").toString("base64"),
    "data:image/png;base64," +
      Buffer.concat([png, Buffer.from("<?php")]).toString("base64"),
  ])
    assert.throws(() => normalizeLogo(v));
  const huge = Buffer.from(png);
  huge.writeUInt32BE(100000, 16);
  assert.throws(() =>
    normalizeLogo("data:image/png;base64," + huge.toString("base64")),
  );
});
