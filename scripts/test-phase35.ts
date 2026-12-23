import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { generateSecret } from "otplib";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import { migrationPlan, applyMigrations } from "../src/backend/migrations.ts";
import { verifySchema } from "./verify-native-schema.ts";
import { Phase34 } from "../src/backend/phase34.ts";
import { Phase35 } from "../src/backend/phase35.ts";
import { PurchaseOnboarding } from "../src/backend/purchase-onboarding.ts";
import {
  adminTestingScope,
  complimentaryAccess,
  availableProducts,
} from "../src/backend/access-grants.ts";
import {
  randomHex,
  passwordHash,
  passwordVerify,
  seal,
  open,
  digest,
} from "../src/backend/crypto.ts";
import {
  reserveIdentifier,
  allocateNamespace,
} from "../src/backend/identifiers.ts";
import { evaluateFeature } from "../src/backend/entitlements.ts";
import { adminReads } from "../src/backend/admin-reads.ts";
import { developmentDeliveryTransport } from "../src/backend/phase3-mail-policy.ts";

import { Platform } from "../src/backend/platform.ts";
async function main() {
  const config = testConfiguration();
  assert.equal(config.database, "blitz_phase3_final_regression_test");
  const profile = JSON.parse(
    readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"]!, "utf8"),
  );
  Object.assign(process.env, profile);
  assert.equal(profile.MAIL_TRANSPORT, "spool");
  const db = database(config),
    c = await db.connection(),
    stamp = randomHex(5),
    password = "Fixture-Permanent-" + randomHex(10) + "!";
  const q = async (sql: string, args: (string | number | null)[] = []) =>
    (await c.execute<RowDataPacket[]>(sql, args))[0];
  const service = new Phase35(c, config),
    purchase = new PurchaseOnboarding(c, config),
    fresh = {
      mfa_at: Math.floor(Date.now() / 1000),
      reauth_at: Math.floor(Date.now() / 1000),
      explicit_reauth_at: Math.floor(Date.now() / 1000),
      assurance: "mfa",
    } as RowDataPacket;
  let groups = 0;
  const pass = (label: string) => {
    groups++;
    console.log("PASS " + label);
  };
  const grantWithId = async (...args: Parameters<Phase35["grant"]>) => {
    const result = await service.grant(...args);
    assert.ok("id" in result && typeof result.id === "string");
    return { ...result, id: result.id };
  };
  const platform = (id: string) =>
    new Platform(
      c,
      {
        user: async () => {
          const [record] = await q(
            "SELECT * FROM be_users WHERE id=? AND status='active'",
            [id],
          );
          assert.ok(record);
          return record;
        },
        audit: async () => {
          throw Error("Unexpected audit during licensing test");
        },
        throttle: async () => {
          throw Error("Unexpected throttle during licensing test");
        },
      },
      config.origin,
    );
  async function user(label: string, role?: string) {
    const email = label + stamp + "@example.invalid",
      secret = generateSecret();
    const [u] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,?,?,'active')",
      [email, label, await passwordHash(password)],
    );
    const id = String(u.insertId);
    await c.execute(
      "INSERT INTO be_contacts(user_id,email,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
      [id, email],
    );
    await reserveIdentifier(c, id, "email", email);
    await c.execute(
      "INSERT INTO be_mfa(user_id,secret_cipher,verified_at,last_step) VALUES (?,?,UTC_TIMESTAMP(),0)",
      [id, await seal(secret, profile.MFA_ENCRYPTION_KEY)],
    );
    if (role)
      await c.execute(
        "INSERT INTO be_platform_roles(user_id,role) VALUES (?,?)",
        [id, role],
      );
    return { id, email, password, secret };
  }
  async function business(owner: string, name: string) {
    const [b] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES (?,'travel','NPR',1,'UTC')",
      [name],
    );
    const id = String(b.insertId);
    await allocateNamespace(c, id, name);
    const [m] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_memberships(user_id,business_id,role,status) VALUES (?,?,'main_owner','active')",
      [owner, id],
    );
    await c.execute(
      "INSERT INTO be_ownership(business_id,membership_id) VALUES (?,?)",
      [id, m.insertId],
    );
    return { id, membership: String(m.insertId) };
  }
  async function mail(userId: string) {
    const [r] = await q(
      "SELECT q.payload_cipher FROM be_purchase_onboarding p JOIN be_security_outbox q ON q.id=p.outbox_id WHERE p.user_id=?",
      [userId],
    );
    const payload = JSON.parse(
      await open(String(r!["payload_cipher"]), profile.MFA_ENCRYPTION_KEY),
    );
    const credential = /Temporary Password: ([^\n]+)/.exec(payload.body)?.[1],
      verification = /#token=([a-f0-9]{64})/.exec(payload.body)?.[1];
    assert.ok(credential && verification);
    return { credential, verification };
  }
  try {
    const plan = await migrationPlan();
    assert.equal(plan.length, 19);
    await applyMigrations(c);
    const ledger = await q("SELECT version,checksum FROM be_schema_migrations");
    assert.equal(ledger.length, 19);
    await verifySchema(
      c,
      plan.flatMap((p) => p.statements),
    );
    await applyMigrations(c);
    assert.deepEqual(
      await q("SELECT version,checksum FROM be_schema_migrations"),
      ledger,
    );
    pass("19 migration checksums, schema and native no-change rerun");
    await c.execute(
      "UPDATE be_product_lifecycle SET lifecycle='available',operational=1 WHERE product_code='task-manager'",
    );
    const admin = await user("products-review-", "products_admin"),
      other = await user("other-products-", "products_admin"),
      internal = await user("internal-review-", "internal_admin"),
      customer = await user("existing-customer-");
    const actor = { userId: admin.id, platformRole: "products_admin" },
      otherActor = { userId: other.id, platformRole: "products_admin" },
      internalActor = { userId: internal.id, platformRole: "internal_admin" };
    const metadata = {
        name: "Isolated Testing " + stamp,
        industry: "travel",
        country: "NP",
        phoneCountry: "NP",
        phone: "",
        email: "",
        address: "",
      },
      key = randomHex(16);
    await assert.rejects(service.testing(internalActor));
    await assert.rejects(
      service.testingWrite(
        actor,
        { ...fresh, explicit_reauth_at: null } as RowDataPacket,
        { action: "create", metadata, requestKey: key },
        randomHex(12),
      ),
    );
    pass(
      "Products Admin permission, actual role separation and explicit fresh-MFA assurance",
    );
    const cc = await db.connection();
    let first;
    try {
      const values = await Promise.all([
        service.testingWrite(
          actor,
          fresh,
          { action: "create", metadata, requestKey: key },
          randomHex(12),
        ),
        new Phase35(cc, config).testingWrite(
          actor,
          fresh,
          { action: "create", metadata, requestKey: key },
          randomHex(12),
        ),
      ]);
      assert.equal(values[0]!.businessId, values[1]!.businessId);
      first = String(values[0]!.businessId);
    } finally {
      cc.release();
    }
    assert.equal(
      Number(
        (
          await q("SELECT COUNT(*) AS n FROM be_memberships WHERE user_id=?", [
            admin.id,
          ])
        )[0]?.["n"],
      ),
      0,
    );
    pass(
      "concurrent idempotent testing-business creation never changes administrator identity or customer membership",
    );
    const second = String(
      (
        await service.testingWrite(
          actor,
          fresh,
          {
            action: "create",
            metadata: {
              ...metadata,
              name: "Other isolated " + stamp,
              industry: "beauty",
            },
            requestKey: randomHex(16),
          },
          randomHex(12),
        )
      ).businessId,
    );
    await assert.rejects(
      service.testingWrite(
        otherActor,
        fresh,
        { action: "select", businessId: first },
        randomHex(12),
      ),
    );
    const real = await business(customer.id, "Genuine fixture " + stamp);
    await assert.rejects(
      service.testingWrite(
        actor,
        fresh,
        {
          action: "reset",
          businessId: real.id,
          revision: 1,
          confirmName: "Genuine fixture " + stamp,
        },
        randomHex(12),
      ),
    );
    assert.equal(await adminTestingScope(c, admin.id, real.id), undefined);
    pass("test/customer and administrator-to-administrator IDOR boundaries");
    await service.testingWrite(
      actor,
      fresh,
      {
        action: "edit",
        businessId: first,
        revision: 1,
        metadata: { ...metadata, industry: "retail" },
      },
      randomHex(12),
    );
    await assert.rejects(
      service.testingWrite(
        actor,
        fresh,
        { action: "edit", businessId: first, revision: 1, metadata },
        randomHex(12),
      ),
    );
    await assert.rejects(
      service.testingWrite(
        actor,
        fresh,
        {
          action: "edit",
          businessId: first,
          revision: 2,
          metadata: {
            ...metadata,
            image: "data:image/svg+xml;base64,PHN2Zy8+",
          },
        },
        randomHex(12),
      ),
    );
    assert.equal(
      String((await service.testing(actor)).selection?.["business_id"]),
      first,
    );
    pass(
      "industry switching persists without workspace replacement; stale edits and executable-image uploads rejected",
    );
    await c.execute(
      "INSERT INTO be_admin_testing_records(id,business_id,record_kind,payload) VALUES (?,?,'fixture','{}'),(?,?,'fixture','{}')",
      [randomHex(16), first, randomHex(16), second],
    );
    await assert.rejects(
      service.testingWrite(
        actor,
        fresh,
        {
          action: "reset",
          businessId: first,
          revision: 2,
          confirmName: "wrong",
        },
        randomHex(12),
      ),
    );
    await service.testingWrite(
      actor,
      fresh,
      {
        action: "reset",
        businessId: first,
        revision: 2,
        confirmName: metadata.name,
      },
      randomHex(12),
    );
    assert.equal(
      Number(
        (
          await q(
            "SELECT COUNT(*) AS n FROM be_admin_testing_records WHERE business_id=?",
            [second],
          )
        )[0]?.["n"],
      ),
      1,
    );
    pass(
      "explicit reset deletes only the selected internal test namespace and preserves other workspaces",
    );
    const feature = await evaluateFeature(
      c,
      admin.id,
      first,
      "task_manager.access",
    );
    assert.equal(feature.eligible, true);
    assert.equal(feature.operational, false);
    assert.equal(
      (await platform(admin.id).licensedMembership("task-manager", first))
        .grantKind,
      "internal_testing",
    );
    await assert.rejects(platform(admin.id).authorize("task-manager", first));
    await service.testingWrite(
      actor,
      fresh,
      { action: "archive", businessId: first, revision: 3 },
      randomHex(12),
    );
    assert.equal(await adminTestingScope(c, admin.id, first), undefined);
    pass(
      "nonfinancial testing entitlement observes archive and technical release restrictions",
    );
    const adminBusinesses = await adminReads(
      c,
      "/administration/businesses",
      actor,
      new URL(config.origin + "/?q=" + encodeURIComponent(metadata.name)),
      {},
    );
    assert.ok("total" in adminBusinesses);
    assert.equal(adminBusinesses.total, 0);
    pass("customer business reports exclude internal testing workspaces");
    const base = {
      name: "Complimentary fixture",
      email: "complimentary-" + stamp + "@example.invalid",
      scope: "selected",
      products: ["task-manager"],
      expiresAt: null,
      justification: "Owner-authorized isolated complimentary fixture",
      requestKey: randomHex(16),
      businessName: "Invitation business",
      industry: "travel",
      country: "NP",
      phoneCountry: "NP",
      phone: "",
    };
    await assert.rejects(
      service.grant(internalActor, fresh, base, randomHex(12)),
    );
    await assert.rejects(
      service.grant(
        actor,
        { ...fresh, explicit_reauth_at: null } as RowDataPacket,
        base,
        randomHex(12),
      ),
    );
    const invite = await grantWithId(actor, fresh, base, randomHex(12)),
      again = await grantWithId(actor, fresh, base, randomHex(12));
    assert.equal(invite.id, again.id);
    const [newUser] = await q("SELECT id FROM be_users WHERE email=?", [
        base.email,
      ]),
      newId = String(newUser!["id"]);
    const [funding] = await q(
      "SELECT order_id,complimentary_grant_id FROM be_purchase_onboarding WHERE user_id=?",
      [newId],
    );
    assert.equal(funding!["order_id"], null);
    assert.equal(funding!["complimentary_grant_id"], invite.id);
    assert.equal(
      Number(
        (
          await q("SELECT COUNT(*) AS n FROM be_orders WHERE user_id=?", [
            newId,
          ])
        )[0]?.["n"],
      ),
      0,
    );
    pass(
      "new complimentary invitation reuses centralized identity/onboarding without synthetic paid records; provisioning is idempotent",
    );
    const original = await mail(newId);
    await purchase.verify({ token: original.verification });
    await assert.rejects(purchase.verify({ token: original.verification }));
    await purchase.reissue(base.email);
    const replacement = await mail(newId);
    assert.notEqual(replacement.credential, original.credential);
    const [setup] = await q(
      "SELECT p.*,ct.verified_at FROM be_purchase_onboarding p JOIN be_contacts ct ON ct.user_id=p.user_id WHERE p.user_id=?",
      [newId],
    );
    assert.ok(setup!["verified_at"]);
    assert.equal(
      await passwordVerify(
        String(setup!["credential_hash"]),
        original.credential,
      ),
      false,
    );
    assert.equal(
      Number(setup!["credential_expires_at"]) - Math.floor(Date.now() / 1000) <=
        86400,
      true,
    );
    pass(
      "complimentary verification replay and temporary-password reissue preserve verified contact and grant validity",
    );
    const permanent = "Activated-Fixture-" + randomHex(10) + "!";
    await purchase.permanentPassword(
      newId,
      { password: permanent, passwordConfirmation: permanent },
      async () => {},
    );
    await c.execute(
      "INSERT INTO be_mfa(user_id,secret_cipher,verified_at,last_step) VALUES (?,?,UTC_TIMESTAMP(),0)",
      [newId, await seal(generateSecret(), profile.MFA_ENCRYPTION_KEY)],
    );
    await purchase.draft(newId, {
      name: "Completed complimentary fixture",
      industry: "travel",
      address: "Isolated test address",
      businessEmail: "business-" + stamp + "@example.invalid",
      businessPhone: "+9779841234567",
      country: "NP",
      phoneCountry: "NP",
    });
    const completed = await purchase.complete(
      {
        ...fresh,
        user_id: newId,
        stage: "active",
        role: "main_owner",
      } as RowDataPacket & {
        role: string;
      },
      async () => {},
    );
    assert.ok(
      await complimentaryAccess(c, newId, completed.businessId, "task-manager"),
    );
    assert.equal(
      (
        await platform(newId).licensedMembership(
          "task-manager",
          completed.businessId,
        )
      ).grantKind,
      "complimentary",
    );
    await assert.rejects(
      platform(newId).authorize("task-manager", completed.businessId),
    );
    assert.equal(
      (
        await purchase.complete(
          {
            ...fresh,
            user_id: newId,
            stage: "active",
            role: "main_owner",
          } as RowDataPacket & {
            role: string;
          },
          async () => {},
        )
      ).businessId,
      completed.businessId,
    );
    pass(
      "normal password, MFA-gated business completion, Main Owner membership and complimentary binding are atomic and repeat-safe",
    );
    const before = await q("SELECT password_hash FROM be_users WHERE id=?", [
        customer.id,
      ]),
      mfaBefore = await q("SELECT * FROM be_mfa WHERE user_id=?", [
        customer.id,
      ]);
    await assert.rejects(
      service.grant(
        actor,
        fresh,
        { ...base, email: customer.email, requestKey: randomHex(16) },
        randomHex(12),
      ),
    );
    await assert.rejects(
      service.grant(
        actor,
        fresh,
        {
          ...base,
          email: customer.email,
          confirmExisting: true,
          businessId: completed.businessId,
          requestKey: randomHex(16),
        },
        randomHex(12),
      ),
    );
    const existing = await grantWithId(
      actor,
      fresh,
      {
        ...base,
        email: customer.email,
        confirmExisting: true,
        businessId: real.id,
        requestKey: randomHex(16),
      },
      randomHex(12),
    );
    assert.deepEqual(
      await q("SELECT password_hash FROM be_users WHERE id=?", [customer.id]),
      before,
    );
    assert.deepEqual(
      await q("SELECT * FROM be_mfa WHERE user_id=?", [customer.id]),
      mfaBefore,
    );
    pass(
      "existing activated customers require deliberate owned-business assignment without replacing passwords or MFA",
    );
    for (const email of [admin.email, internal.email])
      await assert.rejects(
        service.grant(
          actor,
          fresh,
          { ...base, email, requestKey: randomHex(16) },
          randomHex(12),
        ),
      );
    pass(
      "administrator identities cannot be claimed through complimentary customer controls",
    );
    const future = await grantWithId(
      actor,
      fresh,
      {
        ...base,
        email: customer.email,
        confirmExisting: true,
        businessId: real.id,
        scope: "future",
        products: [],
        requestKey: randomHex(16),
      },
      randomHex(12),
    );
    const current = await grantWithId(
      actor,
      fresh,
      {
        ...base,
        email: customer.email,
        confirmExisting: true,
        businessId: real.id,
        scope: "current",
        products: [],
        requestKey: randomHex(16),
      },
      randomHex(12),
    );
    const futureProduct = "phase35-" + stamp;
    await c.execute(
      "INSERT INTO be_products(code,name,description) VALUES (?,'Future available fixture','Isolated Phase 3.5')",
      [futureProduct],
    );
    await c.execute(
      "INSERT INTO be_product_lifecycle(product_code,display_name,lifecycle,operational) VALUES (?,'Future fixture','available',1)",
      [futureProduct],
    );
    assert.equal(
      (
        await q(
          "SELECT product_code FROM be_complimentary_products WHERE grant_id=? AND product_code=?",
          [String(current.id), futureProduct],
        )
      ).length,
      0,
    );
    assert.ok(
      await complimentaryAccess(c, customer.id, real.id, futureProduct),
    );
    await service.grant(
      actor,
      fresh,
      {
        action: "status",
        id: future.id,
        status: "revoked",
        justification: "Explicit isolated revocation of future access",
      },
      randomHex(12),
    );
    assert.equal(
      await complimentaryAccess(c, customer.id, real.id, futureProduct),
      undefined,
    );
    pass(
      "selected/current snapshots differ from deliberate current-and-future authorization; revocation is immediate",
    );
    await c.execute(
      "UPDATE be_complimentary_grants SET expires_at=DATE_SUB(UTC_TIMESTAMP(),INTERVAL 1 SECOND) WHERE id IN (?,?)",
      [String(existing.id), String(current.id)],
    );
    assert.equal(
      await complimentaryAccess(c, customer.id, real.id, "task-manager"),
      undefined,
    );
    pass(
      "fixed expiry and status are evaluated server-side without fake subscriptions",
    );
    const [planRow] = (await purchase.plans()).plans;
    assert.ok(planRow);
    const checkoutInput = {
        name: "Capture customer",
        email: "unapproved-" + stamp + "@example.invalid",
        phone: "9841234567",
        phoneCountry: "NP",
        country: "NP",
        billingAddress: "Test address",
        terms: true,
        productCode: planRow["product_code"],
        planId: String(planRow["id"]),
        requestKey: randomHex(16),
      },
      browser = randomHex();
    const smtp = {
      ...profile,
      MAIL_TRANSPORT: "smtp",
      BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "1",
      BLITZ_PHASE31_SMTP_RECIPIENTS: "approved@example.invalid",
      MAIL_HOST: "smtp.hostinger.com",
      MAIL_PORT: "465",
      MAIL_ENCRYPTION: "ssl",
      MAIL_USERNAME: "products@blitzelement.com",
      MAIL_FROM: "registration@blitzelement.com",
      MAIL_REPLY_TO: "products@blitzelement.com",
      MAIL_SENDER_CONFIRMED: "1",
      MAIL_PASSWORD: "controlled-fixture-only",
    };
    Object.assign(process.env, smtp);
    assert.equal(
      developmentDeliveryTransport(String(checkoutInput.email)),
      "spool",
    );
    assert.equal(
      developmentDeliveryTransport("approved@example.invalid"),
      "smtp",
    );
    const quote = await purchase.checkout(checkoutInput, browser, null);
    await purchase.revise({ checkoutId: quote.id }, browser);
    await assert.rejects(
      purchase.payment(
        { checkoutId: quote.id, outcome: "success", requestKey: randomHex(16) },
        browser,
        null,
      ),
    );
    const corrected = await purchase.checkout(
      { ...checkoutInput, requestKey: randomHex(16) },
      browser,
      null,
    );
    const paid = await purchase.payment(
      {
        checkoutId: corrected.id,
        outcome: "success",
        requestKey: randomHex(16),
      },
      browser,
      null,
    );
    assert.equal(paid.status, "paid");
    await assert.rejects(purchase.revise({ checkoutId: paid.id }, browser));
    const [receipt] = await q(
      "SELECT r.transport FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id JOIN be_phase3_mail_receipts r ON r.outbox_id=p.outbox_id WHERE u.email=?",
      [checkoutInput.email],
    );
    assert.equal(receipt!["transport"], "spool");
    assert.deepEqual(paid.communications.map((m) => m.kind).sort(), [
      "confirmation",
      "registration",
    ]);
    assert.ok(paid.communications.every((m) => m.transport === "spool"));
    const [pendingBefore] = await q(
      "SELECT p.*,u.password_hash FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id WHERE u.email=?",
      [checkoutInput.email],
    );
    const pendingFinancial = await q(
      "SELECT o.*,e.id AS entitlement_id,e.expires_at AS entitlement_expiry FROM be_orders o JOIN be_entitlements e ON e.order_id=o.id WHERE o.id=?",
      [String(pendingBefore!["order_id"])],
    );
    await assert.rejects(purchase.resend({ checkoutId: paid.id }, randomHex()));
    process.env["BLITZ_PHASE31_SMTP_RECIPIENTS"] =
      "approved@example.invalid," + checkoutInput.email;
    const resent = await purchase.resend({ checkoutId: paid.id }, browser);
    assert.equal(resent.outboxIds.length, 2);
    const [pendingAfter] = await q(
      "SELECT p.*,u.password_hash FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id WHERE u.email=?",
      [checkoutInput.email],
    );
    assert.notEqual(
      pendingAfter!["credential_hash"],
      pendingBefore!["credential_hash"],
    );
    assert.equal(
      pendingAfter!["password_hash"],
      pendingBefore!["password_hash"],
    );
    assert.deepEqual(
      await q(
        "SELECT o.*,e.id AS entitlement_id,e.expires_at AS entitlement_expiry FROM be_orders o JOIN be_entitlements e ON e.order_id=o.id WHERE o.id=?",
        [String(pendingBefore!["order_id"])],
      ),
      pendingFinancial,
    );
    const currentDelivery = await purchase.order(paid.id, browser);
    assert.equal(currentDelivery.communications.length, 2);
    assert.ok(
      currentDelivery.communications.every(
        (m) => m.transport === "smtp" && m.state === "queued",
      ),
    );
    await assert.rejects(purchase.resend({ checkoutId: paid.id }, browser));
    const currentCredentials = await mail(String(pendingAfter!["user_id"]));
    assert.ok(currentCredentials.credential && currentCredentials.verification);
    pass(
      "completed pending purchase resends confirmation and fresh verification/temporary credentials after private approval; browser binding, cooldown and unchanged financial records enforced",
    );
    const activeSession = {
      ...fresh,
      user_id: customer.id,
      email: customer.email,
      role: "main_owner",
      platform_role: null,
    } as RowDataPacket & { role: string };
    const customerSecurityBefore = await q(
      "SELECT u.password_hash,m.secret_cipher,m.verified_at FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.id=?",
      [customer.id],
    );
    const activeBrowser = randomHex(),
      activeQuote = await purchase.checkout(
        {
          ...checkoutInput,
          email: customer.email,
          businessId: real.id,
          requestKey: randomHex(16),
        },
        activeBrowser,
        activeSession,
      );
    const activePaid = await purchase.payment(
      {
        checkoutId: activeQuote.id,
        outcome: "success",
        requestKey: randomHex(16),
      },
      activeBrowser,
      activeSession,
    );
    const activeResend = await purchase.resend(
      { checkoutId: activePaid.id },
      activeBrowser,
    );
    assert.equal(activeResend.outboxIds.length, 1);
    const [activeMail] = await q(
      "SELECT payload_cipher FROM be_security_outbox WHERE id=?",
      [activeResend.outboxIds[0]!],
    );
    const activePayload = JSON.parse(
      await open(
        String(activeMail!["payload_cipher"]),
        profile.MFA_ENCRYPTION_KEY,
      ),
    );
    assert.ok(!activePayload.body.includes("Temporary Password:"));
    assert.deepEqual(
      await q(
        "SELECT u.password_hash,m.secret_cipher,m.verified_at FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.id=?",
        [customer.id],
      ),
      customerSecurityBefore,
    );
    const [activeOrder] = await q(
      "SELECT o.business_id FROM be_orders o JOIN be_mock_checkouts mc ON mc.order_id=o.id WHERE mc.id=?",
      [activePaid.id],
    );
    assert.equal(String(activeOrder!["business_id"]), real.id);
    const activeStatus = await purchase.order(activePaid.id, activeBrowser);
    assert.equal(activeStatus.communications[0]!.kind, "confirmation");
    assert.equal(activeStatus.communications.length, 1);
    pass(
      "activated customer additional purchase/resend binds the existing owned business, creates confirmation only and preserves permanent password/MFA",
    );
    Object.assign(process.env, profile);
    pass(
      "unapproved checkout is eligible but privately captured; SMTP is finite/explicit; replaced quotes and completed edits are rejected",
    );
    const recovery = new Phase34(c, config),
      recoveryUser = await user("recovery-customer-");
    await business(recoveryUser.id, "Recovery fixture " + stamp);
    const request = await recovery.request({
      identifier: recoveryUser.email,
      reason: "Lost authenticator and all recovery codes",
    });
    const recoveryData = {
      requestId: request.reference,
      confirmIdentifier: recoveryUser.email,
      justification: "Independently verified isolated recovery regression",
    };
    await assert.rejects(
      recovery.recoveryAction(
        actor,
        { ...fresh, explicit_reauth_at: null } as RowDataPacket,
        {
          ...recoveryData,
          action: "verify",
          methods: ["known_phone", "live_video"],
          verificationNote: "Two independent fixture references verified",
        },
        randomHex(12),
      ),
    );
    await recovery.recoveryAction(
      actor,
      fresh,
      {
        ...recoveryData,
        action: "verify",
        methods: ["known_phone", "live_video"],
        verificationNote: "Two independent fixture references verified",
      },
      randomHex(12),
    );
    await assert.rejects(
      recovery.recoveryAction(
        actor,
        fresh,
        { ...recoveryData, action: "recover" },
        randomHex(12),
      ),
    );
    await assert.rejects(
      recovery.recoveryAction(
        actor,
        fresh,
        { ...recoveryData, action: "review" },
        randomHex(12),
      ),
    );
    await recovery.recoveryAction(
      internalActor,
      fresh,
      { ...recoveryData, action: "review" },
      randomHex(12),
    );
    await recovery.recoveryAction(
      actor,
      fresh,
      { ...recoveryData, action: "recover" },
      randomHex(12),
    );
    const [recovered] = await q(
      "SELECT u.status,u.password_hash,m.verified_at FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.id=?",
      [recoveryUser.id],
    );
    assert.equal(recovered!["status"], "pending");
    assert.equal(recovered!["verified_at"], null);
    const jobs = await q(
      "SELECT payload_cipher FROM be_security_outbox WHERE payload_cipher IS NOT NULL",
    );
    let recoveryToken = "";
    for (const job of jobs) {
      const payload = JSON.parse(
        await open(String(job["payload_cipher"]), profile.MFA_ENCRYPTION_KEY),
      );
      if (
        payload.to === recoveryUser.email &&
        payload.subject === "Blitz Elements assisted account recovery"
      )
        recoveryToken = /#token=([a-f0-9]{64})/.exec(payload.body)?.[1] ?? "";
    }
    assert.ok(recoveryToken);
    const recoveryPassword = "Recovered-Permanent-" + randomHex(10) + "!";
    await recovery.activate({
      token: recoveryToken,
      password: recoveryPassword,
      passwordConfirmation: recoveryPassword,
    });
    await assert.rejects(
      recovery.activate({
        token: recoveryToken,
        password: recoveryPassword,
        passwordConfirmation: recoveryPassword,
      }),
    );
    assert.equal(
      (
        await recovery.request({
          identifier: admin.email,
          reason:
            "Protected administrator must use independent offline recovery",
        })
      ).status,
      "received",
    );
    const protectedRequests = await q(
      "SELECT user_id FROM be_assisted_recovery_requests WHERE requested_identifier=?",
      [admin.email],
    );
    assert.ok(protectedRequests.every((r) => r["user_id"] === null));
    pass(
      "Products Admin assisted recovery retains fresh MFA, independent owner review, protected-admin exclusion, one-use password establishment and mandatory MFA reenrollment",
    );
    const browserInvite = await grantWithId(
      actor,
      fresh,
      {
        ...base,
        email: "browser-comp-" + stamp + "@example.invalid",
        scope: "future",
        products: [],
        requestKey: randomHex(16),
      },
      randomHex(12),
    );
    const [browserUser] = await q("SELECT id FROM be_users WHERE email=?", [
      "browser-comp-" + stamp + "@example.invalid",
    ]);
    const credentials = await mail(String(browserUser!["id"]));
    writeFileSync(
      join(
        process.env["LOCALAPPDATA"]!,
        "BlitzElements/phase3-final/browser-fixtures.json",
      ),
      JSON.stringify(
        {
          admin,
          other,
          customer,
          internal,
          business: real,
          grantId: browserInvite.id,
          invited: {
            id: String(browserUser!["id"]),
            email: "browser-comp-" + stamp + "@example.invalid",
            ...credentials,
          },
          groups,
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    assert.ok((await availableProducts(c)).length);
    console.log(
      `PASS: ${groups} Phase 3.5 real database groups. Capture only; no primary/production mutations.`,
    );
  } finally {
    Object.assign(process.env, profile);
    c.release();
    await db.close();
  }
}
main().catch((e) => {
  console.error(
    "Phase 3.5 isolated verification failed; sensitive details suppressed. " +
      (e instanceof Error
        ? (e.stack?.match(/test-phase35\.ts:\d+:\d+/)?.[0] ?? e.name)
        : "Unknown"),
  );
  process.exitCode = 1;
});
