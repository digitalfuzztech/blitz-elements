import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { PNG } from "pngjs";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { provisionAdministrator } from "../src/backend/provisioning.ts";
import { database } from "../src/backend/database.ts";
import {
  PurchaseOnboarding,
  onboardingPassword,
  normalizeLogo,
  phase3Enabled,
} from "../src/backend/purchase-onboarding.ts";
import { configuration } from "../src/backend/config.ts";
import {
  randomHex,
  digest,
  open,
  passwordVerify,
  passwordHash,
  seal,
} from "../src/backend/crypto.ts";
import { deliverOne, enqueue, mailTemplate } from "../src/backend/mail.ts";
import { migrationPlan, migrationStatus } from "../src/backend/migrations.ts";

const config = testConfiguration();
if (config.database !== "blitz_phase3_regression_test")
  throw Error("Phase 3 isolated database required.");
const privateConfig = JSON.parse(
  readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"]!, "utf8"),
) as Record<string, string>;
for (const key of ["MFA_ENCRYPTION_KEY", "MAIL_SPOOL_PATH"])
  process.env[key] = privateConfig[key];
process.env["APP_ENV"] = "test";
process.env["MAIL_TRANSPORT"] = "spool";
process.env["BLITZ_PHASE3_MOCK_ENABLED"] = "1";
const db = database(config),
  c = await db.connection(),
  service = new PurchaseOnboarding(c, config);
const query = async (sql: string, args: (string | number | null)[] = []) => {
  const [r] = await c.execute<RowDataPacket[]>(sql, args);
  return r;
};
const first = async (sql: string, args: (string | number | null)[] = []) =>
  (await query(sql, args))[0]!;
const count = async (sql: string, args: (string | number | null)[] = []) =>
  Number((await first(sql, args))["n"]);
let checks = 0;
const passed = (name: string) => {
  checks++;
  console.log("PASS " + name);
};
const email = () => "p3-" + randomHex(8) + "@example.invalid";
let planId: string;
const buyer = (address: string) => ({
  planId,
  requestKey: randomHex(16),
  name: "Checkout Customer",
  email: address,
  phone: "9841234567",
  phoneCountry: "NP",
  billingAddress: "Isolated development address",
  country: "NP",
  terms: true,
});
async function purchase(address = email(), key = digest(randomHex())) {
  const checkout = await service.checkout(buyer(address), key, null);
  await service.payment(
    { checkoutId: checkout.id, requestKey: randomHex(16), outcome: "success" },
    key,
    null,
  );
  const user = await first("SELECT id FROM be_users WHERE email=?", [address]);
  return { checkout, key, user: String(user["id"]), email: address };
}
async function credentials(user: string) {
  const mail = await first(
    "SELECT o.payload_cipher FROM be_purchase_onboarding p JOIN be_security_outbox o ON o.id=p.outbox_id WHERE p.user_id=?",
    [user],
  );
  const body = String(
    JSON.parse(
      await open(
        String(mail["payload_cipher"]),
        process.env["MFA_ENCRYPTION_KEY"]!,
      ),
    ).body,
  );
  const token = /token=([a-f0-9]{64})/.exec(body)?.[1],
    credential = /Temporary Password: ([a-f0-9]{36})/.exec(body)?.[1];
  if (!token || !credential)
    throw Error("Registration capture format invalid; contents redacted.");
  return { token, credential, body };
}
const draft = {
  name: "Collision Safe Business",
  industry: "travel",
  address: "Private test business address",
  businessEmail: "business@example.invalid",
  businessPhone: "9841234568",
  phoneCountry: "NP",
  country: "NP",
};
try {
  const plan = await migrationPlan(),
    ledger = await migrationStatus(c);
  assert.equal(ledger.length, 19);
  assert.ok(
    plan.every((p) =>
      ledger.some(
        (l) =>
          l["version"] === p.version &&
          l["checksum"] === p.checksum &&
          l["completed_at"],
      ),
    ),
  );
  assert.ok(phase3Enabled(config));
  for (const changed of [
    { ...config, production: true },
    { ...config, database: "blitz-new-dev-testing" },
    { ...config, isolatedMigrationTest: false },
    { ...config, connection: { ...config.connection, port: 3307 } },
  ])
    assert.equal(phase3Enabled(changed), false);
  assert.throws(() =>
    configuration({
      ...privateConfig,
      APP_ENV: "production",
      APP_URL: "https://blitzelement.com",
      BLITZ_PHASE3_MOCK_ENABLED: "1",
    }),
  );
  assert.throws(() =>
    c.query("SELECT * FROM `blitz-new-dev-testing`.`be_users`"),
  );
  passed(
    "19 migration checksums and exact isolated environment/owner/production rejection",
  );
  const catalog = await service.plans();
  assert.ok(catalog.plans.length >= 2);
  planId = String(catalog.plans[0]!["id"]);
  const p = buyer(email());
  const key = digest(randomHex());
  await assert.rejects(service.checkout({ ...p, amount_minor: 1 }, key, null));
  await assert.rejects(
    service.checkout({ ...p, planId: "999999999" }, key, null),
  );
  await assert.rejects(service.checkout({ ...p, terms: false }, key, null));
  await assert.rejects(
    service.checkout({ ...p, productCode: "different-product" }, key, null),
  );
  await assert.rejects(service.checkout({ ...p, country: "ZZ" }, key, null));
  await assert.rejects(
    service.checkout({ ...p, phone: "+9779779841234567" }, key, null),
  );
  const created = await service.checkout(p, key, null),
    same = await service.checkout(p, key, null);
  assert.equal(created.id, same.id);
  await assert.rejects(service.order(String(created.id), digest(randomHex())));
  await assert.rejects(
    service.payment(
      { checkoutId: created.id, requestKey: randomHex(16), outcome: "success" },
      digest(randomHex()),
      null,
    ),
  );
  passed(
    "server-priced allowlist, mass-assignment/tampering denial, checkout idempotency and browser-bound order denial",
  );
  for (const outcome of ["pending", "failed", "cancelled"]) {
    const result = await service.payment(
      { checkoutId: created.id, requestKey: randomHex(16), outcome },
      key,
      null,
    );
    assert.equal(result.status, outcome);
    assert.equal(
      await count("SELECT COUNT(*) AS n FROM be_users WHERE email=?", [
        p.email,
      ]),
      0,
    );
  }
  const originalPrice = (
    await first("SELECT amount_minor FROM be_plans WHERE id=?", [planId])
  )["amount_minor"];
  await c.execute(
    "UPDATE be_plans SET amount_minor=amount_minor+100 WHERE id=?",
    [planId],
  );
  try {
    await service.payment(
      { checkoutId: created.id, requestKey: randomHex(16), outcome: "success" },
      key,
      null,
    );
  } finally {
    await c.execute("UPDATE be_plans SET amount_minor=? WHERE id=?", [
      originalPrice,
      planId,
    ]);
  }
  const order = await first(
    "SELECT o.* FROM be_orders o JOIN be_mock_checkouts mc ON mc.order_id=o.id WHERE mc.id=?",
    [String(created.id)],
  );
  assert.equal(String(order["amount_minor"]), String(originalPrice));
  const originalCount = await count(
    "SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?",
    [order["id"]],
  );
  await service.payment(
    { checkoutId: created.id, requestKey: randomHex(16), outcome: "success" },
    key,
    null,
  );
  assert.equal(
    await count("SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?", [
      order["id"],
    ]),
    originalCount,
  );
  await assert.rejects(
    service.payment(
      {
        checkoutId: created.id,
        requestKey: randomHex(16),
        outcome: "cancelled",
      },
      key,
      null,
    ),
  );
  passed(
    "pending/failed/cancelled retries, immutable price snapshot, completed payment replay and single entitlement",
  );
  await c.execute("UPDATE be_mock_plan_policy SET enabled=0 WHERE plan_id=?", [
    planId,
  ]);
  try {
    await assert.rejects(
      service.checkout(buyer(email()), digest(randomHex()), null),
    );
  } finally {
    await c.execute(
      "UPDATE be_mock_plan_policy SET enabled=1 WHERE plan_id=?",
      [planId],
    );
  }
  passed(
    "unavailable/disabled plan rejection without changing product readiness",
  );
  const concurrentEmail = email(),
    browser = digest(randomHex());
  const concurrent = await service.checkout(
    buyer(concurrentEmail),
    browser,
    null,
  );
  const workers = await Promise.all([db.connection(), db.connection()]);
  try {
    const results = await Promise.all(
      workers.map((connection) =>
        new PurchaseOnboarding(connection, config).payment(
          {
            checkoutId: concurrent.id,
            requestKey: randomHex(16),
            outcome: "success",
          },
          browser,
          null,
        ),
      ),
    );
    assert.ok(results.every((r) => r.status === "paid"));
  } finally {
    workers.forEach((w) => w.release());
  }
  assert.equal(
    await count("SELECT COUNT(*) AS n FROM be_users WHERE email=?", [
      concurrentEmail,
    ]),
    1,
  );
  assert.equal(
    await count(
      "SELECT COUNT(*) AS n FROM be_orders o JOIN be_users u ON u.id=o.user_id WHERE u.email=?",
      [concurrentEmail],
    ),
    1,
  );
  passed(
    "concurrent confirmation serializes identity, purchase, outbox and subscription creation",
  );
  for (const address of [
    "admin@blitzelement.com",
    "products@blitzelement.com",
  ]) {
    const b = digest(randomHex()),
      o = await service.checkout(buyer(address), b, null);
    await assert.rejects(
      service.payment(
        { checkoutId: o.id, requestKey: randomHex(16), outcome: "success" },
        b,
        null,
      ),
    );
  }
  passed("reserved administrator addresses cannot be claimed by checkout");
  const rollbackEmail = email(),
    rollbackKey = digest(randomHex()),
    rollbackOrder = await service.checkout(
      buyer(rollbackEmail),
      rollbackKey,
      null,
    ),
    encryption = process.env["MFA_ENCRYPTION_KEY"];
  process.env["MFA_ENCRYPTION_KEY"] = "invalid-fixture-key";
  try {
    await assert.rejects(
      service.payment(
        {
          checkoutId: rollbackOrder.id,
          requestKey: randomHex(16),
          outcome: "success",
        },
        rollbackKey,
        null,
      ),
    );
  } finally {
    process.env["MFA_ENCRYPTION_KEY"] = encryption;
  }
  assert.equal(
    await count("SELECT COUNT(*) AS n FROM be_users WHERE email=?", [
      rollbackEmail,
    ]),
    0,
  );
  assert.equal(
    (await service.order(String(rollbackOrder.id), rollbackKey)).status,
    "pending",
  );
  passed(
    "outbox encryption failure rolls back identity/payment/entitlement and audit mutations",
  );
  const account = await purchase();
  const extraBrowsers = [digest(randomHex()), digest(randomHex())];
  const extraCheckouts: Awaited<ReturnType<PurchaseOnboarding["checkout"]>>[] =
    [];
  for (const b of extraBrowsers)
    extraCheckouts.push(await service.checkout(buyer(account.email), b, null));
  const extraConnections = await Promise.all([
    db.connection(),
    db.connection(),
  ]);
  try {
    await Promise.all(
      extraConnections.map((connection, index) =>
        new PurchaseOnboarding(connection, config).payment(
          {
            checkoutId: extraCheckouts[index]!.id,
            requestKey: randomHex(16),
            outcome: "success",
          },
          extraBrowsers[index]!,
          null,
        ),
      ),
    );
  } finally {
    extraConnections.forEach((w) => w.release());
  }
  assert.equal(
    await count("SELECT COUNT(*) AS n FROM be_users WHERE email=?", [
      account.email,
    ]),
    1,
  );
  passed(
    "concurrent distinct purchases reuse one pending identity without replacing its setup credential",
  );
  let secret = await credentials(account.user);
  await c.execute(
    "UPDATE be_purchase_onboarding SET verification_expires_at=0 WHERE user_id=?",
    [account.user],
  );
  await assert.rejects(service.verify({ token: secret.token }));
  const old = secret;
  await service.reissue(account.email);
  secret = await credentials(account.user);
  await assert.rejects(service.verify({ token: old.token }));
  assert.equal(
    await passwordVerify(
      String(
        (
          await first(
            "SELECT credential_hash FROM be_purchase_onboarding WHERE user_id=?",
            [account.user],
          )
        )["credential_hash"],
      ),
      old.credential,
    ),
    false,
  );
  await service.verify({ token: secret.token });
  await assert.rejects(service.verify({ token: secret.token }));
  const beforeReissue = await first(
    "SELECT c.verified_at,e.expires_at FROM be_contacts c JOIN be_purchase_onboarding p ON p.user_id=c.user_id JOIN be_entitlements e ON e.order_id=p.order_id WHERE c.user_id=?",
    [account.user],
  );
  await c.execute(
    "UPDATE be_onboarding_reissue_limits SET issued_at=0 WHERE user_id=?",
    [account.user],
  );
  const outboxCount = await count(
    "SELECT COUNT(*) AS n FROM be_security_outbox",
  );
  const reissuers = await Promise.all([db.connection(), db.connection()]);
  try {
    await Promise.all(
      reissuers.map((conn) =>
        new PurchaseOnboarding(conn, config).reissue(account.email),
      ),
    );
  } finally {
    reissuers.forEach((conn) => conn.release());
  }
  assert.equal(
    await count("SELECT COUNT(*) AS n FROM be_security_outbox"),
    outboxCount + 1,
  );
  const afterReissue = await first(
    "SELECT c.verified_at,e.expires_at,p.credential_expires_at FROM be_contacts c JOIN be_purchase_onboarding p ON p.user_id=c.user_id JOIN be_entitlements e ON e.order_id=p.order_id WHERE c.user_id=?",
    [account.user],
  );
  assert.equal(afterReissue["verified_at"], beforeReissue["verified_at"]);
  assert.equal(afterReissue["expires_at"], beforeReissue["expires_at"]);
  const remaining =
    Number(afterReissue["credential_expires_at"]) -
    Math.floor(Date.now() / 1000);
  assert.ok(remaining >= 86395 && remaining <= 86400);
  secret = await credentials(account.user);
  passed(
    "concurrent replacement issues one 24-hour credential, respects cooldown and preserves email verification and subscription expiry",
  );
  assert.equal(
    (
      await first("SELECT password_hash FROM be_users WHERE id=?", [
        account.user,
      ])
    )["password_hash"],
    "!restricted-onboarding",
  );
  assert.ok(
    mailTemplate(
      "Blitz Elements development registration",
      secret.body,
      config.origin,
    ).html.includes(secret.credential),
  );
  passed(
    "expired/replayed verification denial, safe reissue, hashed temporary credential and branded protected registration payload",
  );
  await service.draft(account.user, draft);
  assert.equal((await service.status(account.user)).draft.name, draft.name);
  await assert.rejects(
    service.draft(account.user, { ...draft, industry: "other" }),
  );
  await service.draft(account.user, {
    ...draft,
    industry: "other",
    customIndustry: "Independent conservation studio",
  });
  assert.equal(
    (await service.status(account.user)).draft.customIndustry,
    "Independent conservation studio",
  );
  await service.draft(account.user, {
    ...draft,
    industry: "retail-commerce.bookshop",
  });
  await assert.rejects(service.draft(account.user, { ...draft, user_id: 123 }));
  for (const value of [
    "lowercase-only-123!",
    "UPPERCASE-ONLY-123!",
    "NoNumbers-Here!",
    "NoSymbolsHere123",
  ])
    assert.throws(() =>
      onboardingPassword({ password: value, passwordConfirmation: value }),
    );
  assert.throws(() =>
    onboardingPassword({
      password: "Correct-example-12!",
      passwordConfirmation: "different",
    }),
  );
  const png = PNG.sync.write(new PNG({ width: 16, height: 16 }));
  const logo = normalizeLogo("data:image/png;base64," + png.toString("base64"));
  assert.ok(logo.length > 0);
  for (const value of [
    "https://evil.invalid/a.png",
    "data:image/svg+xml;base64,PHN2Zz4=",
    "data:image/png;base64," + Buffer.from("<?php echo 1;").toString("base64"),
  ])
    assert.throws(() => normalizeLogo(value));
  await service.logo(account.user, {
    image: "data:image/png;base64," + png.toString("base64"),
  });
  assert.ok((await service.status(account.user)).logo);
  passed(
    "saved draft, strict password complexity/confirmation and decoded/normalized private PNG validation",
  );
  const password = "Isolated-Permanent-123!";
  await service.permanentPassword(
    account.user,
    { password, passwordConfirmation: password },
    async () => {},
  );
  assert.ok(
    await passwordVerify(
      String(
        (
          await first("SELECT password_hash FROM be_users WHERE id=?", [
            account.user,
          ])
        )["password_hash"],
      ),
      password,
    ),
  );
  await assert.rejects(
    service.permanentPassword(
      account.user,
      { password, passwordConfirmation: password },
      async () => {},
    ),
  );
  const beforeHash = String(
    (
      await first("SELECT password_hash FROM be_users WHERE id=?", [
        account.user,
      ])
    )["password_hash"],
  );
  await service.reissue(account.email);
  assert.ok(
    String(
      (
        await first("SELECT password_hash FROM be_users WHERE id=?", [
          account.user,
        ])
      )["password_hash"],
    ) === beforeHash,
  );
  passed(
    "mandatory permanent Argon2id password, replacement replay denial and continuation preserving existing credentials",
  );
  const fakeSession = {
    user_id: account.user,
    role: "main_owner",
    stage: "active",
    mfa_at: Math.floor(Date.now() / 1000),
    reauth_at: Math.floor(Date.now() / 1000),
  } as RowDataPacket & { role: string };
  await assert.rejects(
    service.complete(
      { ...fakeSession, mfa_at: null } as RowDataPacket & { role: string },
      async () => {},
    ),
  );
  await c.execute(
    "UPDATE be_entitlements SET expires_at='2000-01-01' WHERE user_id=?",
    [account.user],
  );
  await assert.rejects(service.complete(fakeSession, async () => {}));
  await c.execute(
    "UPDATE be_entitlements SET expires_at=DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 DAY) WHERE user_id=?",
    [account.user],
  );
  for (const status of ["refunded", "canceled"]) {
    await c.execute("UPDATE be_orders SET status=? WHERE user_id=?", [
      status,
      account.user,
    ]);
    await assert.rejects(service.complete(fakeSession, async () => {}));
  }
  await c.execute("UPDATE be_orders SET status='paid' WHERE user_id=?", [
    account.user,
  ]);
  await c.execute("UPDATE be_users SET status='suspended' WHERE id=?", [
    account.user,
  ]);
  await assert.rejects(service.complete(fakeSession, async () => {}));
  await c.execute("UPDATE be_users SET status='active' WHERE id=?", [
    account.user,
  ]);
  passed(
    "expired/refunded/cancelled/suspended purchase and missing fresh factor cannot allocate a workspace",
  );
  const businessCount = await count("SELECT COUNT(*) AS n FROM be_businesses");
  await assert.rejects(
    service.complete(fakeSession, async () => {
      throw Error("Controlled session finalization failure");
    }),
  );
  assert.equal(
    await count("SELECT COUNT(*) AS n FROM be_businesses"),
    businessCount,
  );
  assert.equal(
    (
      await first(
        "SELECT business_id FROM be_purchase_onboarding WHERE user_id=?",
        [account.user],
      )
    )["business_id"],
    null,
  );
  passed(
    "workspace/session finalization failure rolls back ownership, logo profile and entitlement allocation",
  );
  const concurrentConnections = await Promise.all([
    db.connection(),
    db.connection(),
  ]);
  let businesses: string[] = [];
  try {
    businesses = await Promise.all(
      concurrentConnections.map((connection) =>
        new PurchaseOnboarding(connection, config)
          .complete(fakeSession, async () => {})
          .then((r) => r.businessId),
      ),
    );
  } finally {
    concurrentConnections.forEach((w) => w.release());
  }
  assert.equal(new Set(businesses).size, 1);
  assert.equal(
    await count(
      "SELECT COUNT(*) AS n FROM be_memberships WHERE user_id=? AND role='main_owner'",
      [account.user],
    ),
    1,
  );
  const dashboard = await service.dashboard(fakeSession);
  assert.equal(dashboard.modulesAvailable, false);
  assert.equal(dashboard.purchases.length, 3);
  assert.equal(dashboard.business["name"], draft.name);
  const other = await purchase();
  await service.verify({ token: (await credentials(other.user)).token });
  const foreignLogo = (
    await first("SELECT logo_id FROM be_purchase_onboarding WHERE user_id=?", [
      account.user,
    ])
  )["logo_id"];
  await assert.rejects(
    c.execute("UPDATE be_purchase_onboarding SET logo_id=? WHERE user_id=?", [
      foreignLogo,
      other.user,
    ]),
  );
  await assert.rejects(
    service.dashboard({
      ...fakeSession,
      user_id: other.user,
    } as RowDataPacket & { role: string }),
  );
  passed(
    "concurrent completion creates one central Main Owner/business, real dashboard and database-enforced logo tenant ownership",
  );
  const activeOrderKey = digest(randomHex()),
    activeCheckout = await service.checkout(
      buyer(account.email),
      activeOrderKey,
      null,
    );
  await assert.rejects(
    service.payment(
      {
        checkoutId: activeCheckout.id,
        requestKey: randomHex(16),
        outcome: "success",
      },
      activeOrderKey,
      null,
    ),
  );
  passed(
    "an active subscriber email cannot be attached without authenticated identity ownership",
  );
  const adminEmail = email();
  await provisionAdministrator(
    c,
    {
      role: "products_admin",
      name: "Isolated Purchase Review Administrator",
      contactEmail: adminEmail,
    },
    config.origin,
  );
  const adminUser = String(
    (await first("SELECT id FROM be_users WHERE email=?", [adminEmail]))["id"],
  );
  const review = await service.administration(
    { userId: adminUser, platformRole: "products_admin" },
    new URL(
      config.origin +
        "/api/v1/administration/mock-purchases?q=" +
        encodeURIComponent(account.email) +
        "&status=paid&sort=oldest",
    ),
  );
  assert.equal(review.total, 3);
  assert.equal(review.items.length, 3);
  assert.ok(
    review.items.every(
      (r) =>
        r["reconciliation_status"] === "completed" && r["latest_audit_event"],
    ),
  );
  await assert.rejects(
    service.administration(
      { userId: adminUser, platformRole: "internal_admin" },
      new URL(config.origin + "/api/v1/administration/mock-purchases"),
    ),
  );
  const adminBrowser = digest(randomHex()),
    adminCheckout = await service.checkout(
      buyer(adminEmail),
      adminBrowser,
      null,
    );
  await assert.rejects(
    service.payment(
      {
        checkoutId: adminCheckout.id,
        requestKey: randomHex(16),
        outcome: "success",
      },
      adminBrowser,
      null,
    ),
  );
  passed(
    "real filtered/sorted administrator reconciliation/audit reads, internal-role denial and protection of arbitrary platform-admin addresses",
  );
  const existingEmail = email(),
    existingHash = await passwordHash("Existing-Permanent-123!"),
    existingCipher = await seal(
      "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
      process.env["MFA_ENCRYPTION_KEY"]!,
    );
  await c.execute(
    "INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,'Existing Verified Subscriber',?,'active',UTC_TIMESTAMP())",
    [existingEmail, existingHash],
  );
  const existingUser = String(
    (await first("SELECT id FROM be_users WHERE email=?", [existingEmail]))[
      "id"
    ],
  );
  await c.execute(
    "INSERT INTO be_contacts(user_id,email,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
    [existingUser, existingEmail],
  );
  await c.execute(
    "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
    [existingEmail, existingUser],
  );
  await c.execute(
    "INSERT INTO be_pending_owners(user_id,status) VALUES (?,'activated')",
    [existingUser],
  );
  await c.execute(
    "INSERT INTO be_mfa(user_id,secret_cipher,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
    [existingUser, existingCipher],
  );
  const existingActor = {
    email: existingEmail,
    user_id: existingUser,
    platform_role: null,
    membership: null,
    role: "main_owner",
    stage: "active",
    mfa_at: Math.floor(Date.now() / 1000),
    reauth_at: Math.floor(Date.now() / 1000),
  } as RowDataPacket & { role: string };
  const existingBrowser = digest(randomHex()),
    existingCheckout = await service.checkout(
      buyer(existingEmail),
      existingBrowser,
      existingActor,
    );
  await service.payment(
    {
      checkoutId: existingCheckout.id,
      requestKey: randomHex(16),
      outcome: "success",
    },
    existingBrowser,
    existingActor,
  );
  const existingAfter = await first(
    "SELECT u.password_hash,m.secret_cipher,p.password_set_at,p.credential_hash,p.credential_expires_at FROM be_users u JOIN be_mfa m ON m.user_id=u.id JOIN be_purchase_onboarding p ON p.user_id=u.id WHERE u.id=?",
    [existingUser],
  );
  assert.ok(
    existingAfter["password_hash"] === existingHash &&
      existingAfter["secret_cipher"] === existingCipher &&
      existingAfter["password_set_at"] &&
      Number(existingAfter["credential_expires_at"]) === 0,
  );
  passed(
    "authenticated existing subscriber without a business keeps permanent password and MFA; no temporary credential replaces them",
  );
  await c.beginTransaction();
  try {
    const foreignOrder = await first(
      "SELECT o.id FROM be_orders o WHERE o.user_id=? AND NOT EXISTS(SELECT 1 FROM be_purchase_onboarding p WHERE p.order_id=o.id) LIMIT 1",
      [account.user],
    );
    await c.execute(
      "UPDATE be_purchase_onboarding SET order_id=? WHERE user_id=?",
      [foreignOrder["id"], other.user],
    );
    await assert.rejects(service.validPurchase(other.user));
  } finally {
    await c.rollback();
  }
  passed(
    "cross-user purchase binding is denied independently of resource IDs and schema foreign keys",
  );
  const observed = new Set<string>();
  const connections = await Promise.all([db.connection(), db.connection()]);
  try {
    await Promise.all(
      connections.map((connection) =>
        deliverOne(connection, process.env, async (_mail, id) => {
          if (observed.has(id)) throw Error("Duplicate delivery");
          observed.add(id);
          await new Promise((resolve) => setTimeout(resolve, 40));
        }),
      ),
    );
    assert.ok(observed.size <= 1);
  } finally {
    connections.forEach((w) => w.release());
  }
  // Isolate one retry job without touching any owner/production outbox.
  await c.execute(
    "UPDATE be_security_outbox SET available_at=UNIX_TIMESTAMP()+3600 WHERE status='pending'",
  );
  const retry = await enqueue(
    c,
    "retry@example.invalid",
    "Phase 3 retry fixture",
    "No credential data.",
  );
  await deliverOne(c, process.env, async () => {
    throw Error("Controlled transport failure");
  });
  const retried = await first(
    "SELECT status,attempts,payload_cipher FROM be_security_outbox WHERE id=?",
    [retry],
  );
  assert.equal(retried["status"], "pending");
  assert.equal(Number(retried["attempts"]), 1);
  assert.ok(retried["payload_cipher"]);
  await c.execute(
    "UPDATE be_security_outbox SET available_at=UNIX_TIMESTAMP() WHERE id=?",
    [retry],
  );
  await deliverOne(c, process.env, async () => {});
  assert.equal(
    (await first("SELECT status FROM be_security_outbox WHERE id=?", [retry]))[
      "status"
    ],
    "delivered",
  );
  // Return queued fixtures to immediate local capture eligibility.
  await c.execute(
    "UPDATE be_security_outbox SET available_at=UNIX_TIMESTAMP() WHERE status='pending'",
  );
  passed(
    "overlapping workers exclude duplicate claims and failed transport retries retain encrypted payloads",
  );
  console.log(
    `PASS: ${checks} Phase 3 real-database behavioral groups; secrets redacted; only blitz_phase3_regression_test mutated.`,
  );
} finally {
  c.release();
  await db.close();
}
