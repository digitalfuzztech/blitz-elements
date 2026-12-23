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
    APP_URL: "http://localhost:3001",
    DB_NAME: "blitz_phase3_test",
    DB_HOST: "127.0.0.1",
    DB_USERNAME: "fixture",
    DB_PASSWORD: "fixture",
  }),
  isolatedMigrationTest: true,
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
test("mock purchasing requires isolated local authorization and private capture, irrespective of request flags", () => {
  const production = {
    APP_ENV: "production",
    APP_URL: "https://blitzelement.com",
    DB_HOST: "127.0.0.1",
    DB_NAME: "fixture",
    DB_USERNAME: "fixture",
    DB_PASSWORD: "fixture",
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    MAIL_TRANSPORT: "smtp",
    MAIL_SENDER_CONFIRMED: "1",
    MAIL_HOST: "smtp.example.invalid",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "fixture",
    MAIL_PASSWORD: "fixture",
    MAIL_FROM: "fixture@example.invalid",
  };
  assert.ok(configuration(production).production);
  assert.throws(() =>
    configuration({ ...production, BLITZ_PHASE3_MOCK_ENABLED: "1" }),
  );
  assert.ok(phase3Enabled(config, env));
  for (const changed of [
    { ...env, BLITZ_PHASE3_TEST_AUTHORIZED: "0" },
    { ...env, BLITZ_PHASE3_MOCK_ENABLED: "0" },
    { ...env, MAIL_TRANSPORT: "smtp" },
  ])
    assert.equal(phase3Enabled(config, changed), false);
  for (const changed of [
    { ...config, production: true },
    { ...config, mode: "development" },
    { ...config, database: "blitz-new-dev-testing" },
    { ...config, origin: "https://blitzelement.com" },
    { ...config, isolatedMigrationTest: false },
  ])
    assert.equal(phase3Enabled(changed, env), false);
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
