import { test } from "node:test";
import assert from "node:assert/strict";
import { sendMail } from "../src/backend/mail.ts";
import {
  internationalPhone,
  countries,
  countryCode,
  nationalPhoneDisplay,
} from "../src/lib/international-phone.ts";
import {
  phase3MailMode,
  phase3RecipientAllowed,
} from "../src/backend/phase3-mail-policy.ts";
import {
  onboardingCredentialValid,
  temporaryPasswordLifetime,
} from "../src/backend/purchase-onboarding.ts";
import {
  businessIndustries,
  businessNiches,
} from "../src/lib/business-industries.ts";

test("international metadata shares strict E.164 normalization across browser and server", () => {
  assert.ok(countries.length > 240);
  assert.equal(nationalPhoneDisplay("+9779841234567", "NP"), "9841234567");
  assert.equal(nationalPhoneDisplay("+390212345678", "IT"), "0212345678");
  for (const [country, local, expected] of [
    ["NP", "9841234567", "+9779841234567"],
    ["IN", "9123456789", "+919123456789"],
    ["US", "2025550123", "+12025550123"],
    ["GB", "020 7946 0018", "+442079460018"],
    ["AU", "0412 345 678", "+61412345678"],
    ["AE", "050 123 4567", "+971501234567"],
  ]) {
    assert.equal(internationalPhone(local, country), expected);
    assert.equal(internationalPhone(expected, country), expected);
  }
  for (const number of [
    "+977+9779841234567",
    "+9779779841234567",
    "abc9841234567",
    "123",
    "+12025550123 ext 5",
    "+999123456789",
  ])
    assert.throws(() => internationalPhone(number, "NP"));
  assert.throws(() => countryCode("Nepal"));
  assert.throws(() => internationalPhone("2025550123", "ZZ"));
  // Residence is validated separately; a Nepali resident may have a US phone.
  assert.equal(countryCode("NP"), "NP");
  assert.equal(internationalPhone("2025550123", "US"), "+12025550123");
});
test("live SMTP requires an exact isolated private policy and a finite approved recipient set", async () => {
  const env = {
    APP_ENV: "test",
    APP_URL: "http://localhost:3001",
    DB_NAME: "blitz_phase3_test",
    DB_HOST: "127.0.0.1",
    DB_PORT: "3306",
    BLITZ_PHASE3_TEST_AUTHORIZED: "1",
    BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "1",
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "smtp.hostinger.com",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "products@blitzelement.com",
    MAIL_PASSWORD: "not-a-real-password",
    MAIL_FROM: "registration@blitzelement.com",
    MAIL_REPLY_TO: "products@blitzelement.com",
    MAIL_SENDER_CONFIRMED: "1",
    BLITZ_PHASE31_SMTP_RECIPIENTS: "approved@example.invalid",
  };
  assert.equal(phase3MailMode(env), "smtp");
  assert.ok(phase3RecipientAllowed("approved@example.invalid", env));
  assert.equal(phase3RecipientAllowed("other@example.invalid", env), false);
  for (const change of [
    { APP_ENV: "production" },
    { DB_NAME: "blitz-new-dev-testing" },
    { DB_HOST: "remote.example" },
    { APP_URL: "https://blitzelement.com" },
    { MAIL_PASSWORD: "" },
    { BLITZ_PHASE31_SMTP_RECIPIENTS: "*" },
    { BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "0" },
  ])
    assert.equal(phase3MailMode({ ...env, ...change }), null);
  let calls = 0;
  const mail = {
    to: "approved@example.invalid",
    subject: "Temporary Password",
    body: "Non-production transport contract fixture.",
  };
  const transport = (accepted: string[]) => () => ({
    sendMail: async () => {
      calls++;
      return { accepted };
    },
    close: () => {},
  });
  await sendMail(mail, "a".repeat(32), env, transport([mail.to]));
  await assert.rejects(sendMail(mail, "b".repeat(32), env, transport([])));
  await assert.rejects(
    sendMail(
      { ...mail, to: "unapproved@example.invalid" },
      "c".repeat(32),
      env,
      transport([mail.to]),
    ),
  );
  assert.equal(calls, 2, "Unapproved recipients never reach the transport.");
});
test("Temporary Password expires at the exact 24-hour boundary under a controlled clock", () => {
  const issued = 1800000000;
  const record = {
    credential_expires_at: issued + temporaryPasswordLifetime,
    credential_used_at: null,
    password_set_at: null,
  };
  assert.equal(temporaryPasswordLifetime, 24 * 60 * 60);
  assert.ok(onboardingCredentialValid(record, issued + 86400 - 1));
  assert.equal(onboardingCredentialValid(record, issued + 86400), false);
  assert.equal(onboardingCredentialValid(record, issued + 86401), false);
  assert.equal(
    onboardingCredentialValid(
      { ...record, credential_used_at: issued + 1 },
      issued + 2,
    ),
    false,
  );
  assert.equal(
    onboardingCredentialValid(
      { ...record, password_set_at: "2026-01-01" },
      issued + 2,
    ),
    false,
  );
});
test("business niches have stable unique IDs and preserve legacy classifications", () => {
  assert.ok(businessNiches.length >= 80);
  assert.equal(
    new Set(businessIndustries.map((i) => i[0])).size,
    businessIndustries.length,
  );
  assert.ok(businessIndustries.some((i) => i[0] === "travel"));
  assert.ok(businessIndustries.some((i) => i[0] === "other"));
  assert.ok(
    businessNiches.every((n) => n.id.length <= 60 && n.parent && n.group),
  );
});
