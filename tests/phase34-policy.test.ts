import { test } from "node:test";
import assert from "node:assert/strict";
import type { RowDataPacket } from "mysql2/promise";
import {
  freshRecoveryAssurance,
  identityVerification,
} from "../src/backend/phase34.ts";
import { workspaceTemplate } from "../src/lib/workspace-templates.ts";
import { businessIndustries } from "../src/lib/business-industries.ts";
import {
  setupToken,
  setupIdentity,
  setupMatches,
} from "../src/backend/setup-token.ts";
test("setup grants bind a high-entropy token to its identity selector and issued contact", () => {
  const grant = setupToken("42", "verified@example.invalid");
  assert.match(grant.token, /^[a-f0-9]{64}$/);
  assert.equal(setupIdentity(grant.token), "42");
  assert.ok(setupMatches(grant.token, "VERIFIED@example.invalid", grant.hash));
  assert.equal(
    setupMatches(grant.token, "other@example.invalid", grant.hash),
    false,
  );
  assert.equal(setupIdentity("invalid"), null);
  assert.notEqual(
    setupToken("42", "verified@example.invalid").token,
    grant.token,
  );
});
test("assisted recovery requires recent password/MFA assurance and never accepts device-only assurance", () => {
  const time = Math.floor(Date.now() / 1000);
  const session = {
    mfa_at: time,
    reauth_at: time,
    assurance: "mfa",
    explicit_reauth_at: time,
  } as RowDataPacket;
  assert.doesNotThrow(() => freshRecoveryAssurance(session));
  for (const changed of [
    { mfa_at: time - 301 },
    { reauth_at: time - 301 },
    { mfa_at: null },
    { explicit_reauth_at: null },
    { explicit_reauth_at: time - 301 },
    { reauth_at: null },
    { assurance: "trusted_device" },
  ])
    assert.throws(() =>
      freshRecoveryAssurance({ ...session, ...changed } as RowDataPacket),
    );
});
test("identity evidence requires two independent methods and a documented non-secret reference", () => {
  const base = {
    methods: ["known_phone", "business_records"],
    verificationNote:
      "Independent verified evidence reference for customer review",
  };
  assert.equal(identityVerification(base).methods.length, 2);
  for (const methods of [
    ["email"],
    ["known_phone", "known_phone"],
    ["known_phone", "email"],
    [],
    ["unknown", "business_records"],
  ])
    assert.throws(() => identityVerification({ ...base, methods }));
  assert.throws(() =>
    identityVerification({ ...base, verificationNote: "short" }),
  );
});
test("every supported business category has a stable presentation template without fabricated product metrics", () => {
  for (const [key, label] of businessIndustries) {
    const template = workspaceTemplate(key);
    assert.equal(template.industry, label);
    assert.equal(template.title, label + " overview");
    assert.ok(template.widgets.includes("products"));
    assert.ok(!("revenue" in template));
  }
});
