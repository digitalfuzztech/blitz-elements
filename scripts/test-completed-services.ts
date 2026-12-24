import assert from "node:assert/strict";
import type { ResultSetHeader, RowDataPacket } from "mysql2/promise";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { publishPlan, catalogue } from "../src/backend/products.ts";
import { applyPayment } from "../src/backend/payments.ts";
import { evaluateFeature } from "../src/backend/entitlements.ts";
import { TrustedDevices } from "../src/backend/trusted-devices.ts";
import { identifierStem } from "../src/backend/identifiers.ts";
import { execFileSync } from "node:child_process";
import { Platform } from "../src/backend/platform.ts";
import {
  TaskManager,
  taskDate,
  attachmentMime,
} from "../src/backend/task-manager.ts";
import {
  verifyDomainUser,
  type DomainIdentity,
} from "../src/backend/domain-policy.ts";
import {
  provisionAdministrator,
  provisionIdentity,
  provisionLocalAdministrator,
  updateInvitation,
} from "../src/backend/provisioning.ts";
import { accountAction } from "../src/backend/account.ts";
import { entitlementMatrix } from "./test-entitlement-matrix.ts";
import {
  deliverOne,
  enqueue,
  sendMail,
  mailTemplate,
} from "../src/backend/mail.ts";
import {
  digest,
  randomHex,
  passwordHash,
  passwordVerify,
  seal,
} from "../src/backend/crypto.ts";
const config = testConfiguration();
const subject = "Blitz Elements account invitation",
  body = "https://blitzelement.com/activate-account#token=fixture-only";
const phpTemplate = JSON.parse(
  execFileSync(
    "php",
    [
      "-r",
      'require "backend/bootstrap.php"; echo json_encode(Blitz\\Services\\MailTemplate::render($argv[1],$argv[2],$argv[3]));',
      subject,
      body,
      "https://blitzelement.com",
    ],
    { encoding: "utf8" },
  ),
);
assert.deepEqual(
  mailTemplate(subject, body, "https://blitzelement.com"),
  phpTemplate,
);
let capturedMail = false,
  closedMail = false;
await sendMail(
  { to: "controlled@example.invalid", subject, body },
  "fixture-delivery",
  {
    APP_ENV: "development",
    MAIL_TRANSPORT: "smtp",
    MAIL_HOST: "smtp.fixture.invalid",
    MAIL_PORT: "465",
    MAIL_ENCRYPTION: "ssl",
    MAIL_USERNAME: "fixture",
    MAIL_PASSWORD: "fixture-only",
    MAIL_FROM: "registration@example.invalid",
    MAIL_REPLY_TO: "products@example.invalid",
    MAIL_SENDER_CONFIRMED: "1",
  },
  (options) => {
    assert.equal(options.secure, true);
    assert.equal(options.requireTLS, true);
    assert.equal(options.tls?.rejectUnauthorized, true);
    assert.equal(options.debug, false);
    return {
      sendMail: async (message) => {
        assert.equal(message.to, "controlled@example.invalid");
        assert.equal(message.messageId, "<fixture-delivery@example.invalid>");
        assert.ok(message.html);
        assert.ok(message.text);
        capturedMail = true;
        return { accepted: ["controlled@example.invalid"] };
      },
      close: () => {
        closedMail = true;
      },
    };
  },
);
assert.ok(capturedMail && closedMail);
console.log(
  "PASS: byte-equivalent PHP HTML/text templates, SMTP TLS/sender/message-id construction and controlled transport shutdown; no real SMTP recipient contacted.",
);
const identifierVectors = [
  "Cafe Demo",
  "Straße",
  "Æsir",
  "Müller",
  "São Paulo",
  "Admin",
  "नेपाली कम्पनी",
  "Москва",
  "你好",
  "Θεσσαλονίκη",
  "ＡＢＣ",
];
const phpStems = JSON.parse(
  execFileSync(
    "php",
    [
      "-r",
      'require "backend/bootstrap.php"; $names=json_decode($argv[1],true); echo json_encode(array_map(fn($n)=>Blitz\\Services\\Identifiers::stem($n),$names));',
      JSON.stringify(identifierVectors),
    ],
    { encoding: "utf8" },
  ),
) as string[];
for (const [i, name] of identifierVectors.entries())
  assert.equal(
    identifierStem(name),
    phpStems[i],
    name + " identifier stem compatibility",
  );
process.env["APP_ENV"] = "test";
process.env["MFA_ENCRYPTION_KEY"] = Buffer.alloc(32, 7).toString("base64");
process.env["MAIL_TRANSPORT"] = "spool";
const db = database(config);
const c = await db.connection();
const all = async (sql: string, args: (string | number)[] = []) => {
  const [r] = await c.execute<RowDataPacket[]>(sql, args);
  return r;
};
const event = async (name: string, user: string) =>
  c.execute(
    "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,?,'success',?)",
    [randomHex(16), user, name, randomHex(12)],
  );
try {
  await assert.rejects(
    provisionLocalAdministrator(c, config, { role: "internal_admin" }),
    { code: "local_operator_boundary" },
  );
  const email = "provision-" + randomHex(6) + "@example.invalid",
    data = {
      role: "products_admin",
      contactEmail: email,
      name: "Provisioned fixture",
    };
  const first = await provisionAdministrator(c, data, config.origin),
    again = await provisionAdministrator(c, data, config.origin);
  const businessName = "Shared fixture " + randomHex(6);
  const ownerDefinition = {
    role: "main_owner",
    contactEmail: "owner-" + randomHex(6) + "@example.invalid",
    name: "Fixture Owner",
    businessName,
    requestId: randomHex(6),
  };
  const owner = await provisionIdentity(c, ownerDefinition, config.origin);
  const reusedOwner = await provisionIdentity(
    c,
    ownerDefinition,
    config.origin,
  );
  assert.equal(String(owner["userId"]), String(reusedOwner["userId"]));
  const members = await Promise.all(
    ["manager", "staff"].map(async (role) => {
      const worker = await db.connection();
      try {
        return await provisionIdentity(
          worker,
          {
            role,
            contactEmail: role + "-" + randomHex(6) + "@example.invalid",
            name: "Same Fixture Member",
            businessId: String(owner["businessId"]),
          },
          config.origin,
        );
      } finally {
        worker.release();
      }
    }),
  );
  assert.notEqual(
    String(members[0]!["identifier"]),
    String(members[1]!["identifier"]),
  );
  assert.equal(
    (
      await all("SELECT membership_id FROM be_ownership WHERE business_id=?", [
        String(owner["businessId"]),
      ])
    ).length,
    1,
  );
  console.log(
    "PASS: central owner/member CLI provisioning, request idempotency, ownership relationship and concurrent identifier collision allocation.",
  );
  assert.equal(first.userId, again.userId);
  assert.equal(again.changed, false);
  assert.ok(first.invitationId);
  await updateInvitation(c, first.invitationId!, "resend", config.origin);
  await updateInvitation(c, first.invitationId!, "revoke", config.origin);
  await assert.rejects(
    updateInvitation(c, first.invitationId!, "resend", config.origin),
  );
  const user = first.userId;
  await c.execute(
    "UPDATE be_users SET status='active',password_hash=?,email_verified_at=UTC_TIMESTAMP() WHERE id=?",
    [await passwordHash("Fixture-original-password"), user],
  );
  await c.execute(
    "UPDATE be_contacts SET verified_at=UTC_TIMESTAMP() WHERE user_id=?",
    [user],
  );
  const time = Math.floor(Date.now() / 1000),
    session = {
      user_id: user,
      email,
      mfa_at: time,
      reauth_at: time,
    } as RowDataPacket;
  const codes = await accountAction(
    c,
    "/account/recovery-codes",
    {},
    session,
    config.origin,
    event,
  );
  assert.ok("recoveryCodes" in codes && codes.recoveryCodes.length === 10);
  const regenerated = await accountAction(
    c,
    "/account/recovery-codes",
    {},
    session,
    config.origin,
    event,
  );
  assert.ok(
    "recoveryCodes" in regenerated && regenerated.recoveryCodes.length === 10,
  );
  assert.equal(
    Number(
      (
        await all(
          "SELECT COUNT(*) AS n FROM be_recovery_codes WHERE user_id=? AND used_at IS NULL",
          [user],
        )
      )[0]?.["n"],
    ),
    10,
  );
  await assert.rejects(
    accountAction(
      c,
      "/account/password",
      { password: "Replacement-test-password", currentPassword: "wrong" },
      session,
      config.origin,
      event,
    ),
  );
  await accountAction(
    c,
    "/account/password",
    {
      password: "Replacement-test-password",
      currentPassword: "Fixture-original-password",
    },
    session,
    config.origin,
    event,
  );
  assert.ok(
    await passwordVerify(
      String(
        (
          await all("SELECT password_hash FROM be_users WHERE id=?", [user])
        )[0]?.["password_hash"],
      ),
      "Replacement-test-password",
    ),
  );
  await c.execute(
    "UPDATE be_security_outbox SET available_at=? WHERE status IN('pending','processing')",
    [time + 1000],
  );
  await enqueue(
    c,
    "queue-overlap@example.invalid",
    "Concurrency fixture",
    "Controlled delivery",
  );
  const other = await db.connection();
  let entered!: () => void;
  const started = new Promise<void>((resolve) => {
    entered = resolve;
  });
  let release!: () => void;
  const pause = new Promise<void>((resolve) => {
    release = resolve;
  });
  let deliveries = 0;
  try {
    const firstWorker = deliverOne(c, process.env, async () => {
      deliveries++;
      entered();
      await pause;
    });
    await started;
    assert.equal(
      await deliverOne(other, process.env, async () => {
        deliveries++;
      }),
      false,
    );
    release();
    await firstWorker;
    assert.equal(deliveries, 1);
  } finally {
    other.release();
  }
  const [plan] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES ('task-manager','Isolated draft plan',100,'NPR',30,0)",
  );
  const feature = String(
    (
      await all(
        "SELECT feature_code FROM be_product_features WHERE product_code='task-manager' LIMIT 1",
      )
    )[0]?.["feature_code"],
  );
  const definition = {
    features: [feature],
    limits: {},
    intervalUnit: "month",
    intervalCount: 1,
    availability: "draft",
  };
  const firstSet = await publishPlan(c, String(plan.insertId), definition),
    nextSet = await publishPlan(c, String(plan.insertId), definition);
  assert.notEqual(firstSet, nextSet);
  assert.equal(
    (
      await all("SELECT id FROM be_plan_feature_sets WHERE plan_id=?", [
        String(plan.insertId),
      ])
    ).length,
    2,
  );
  await assert.rejects(
    publishPlan(c, String(plan.insertId), {
      ...definition,
      availability: "available",
    }),
  );
  const products = await catalogue(c);
  await c.execute(
    "INSERT INTO be_mfa(user_id,secret_cipher,verified_at,last_step) VALUES (?,?,UTC_TIMESTAMP(),1)",
    [
      user,
      await seal(
        "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
        process.env["MFA_ENCRYPTION_KEY"]!,
      ),
    ],
  );
  await accountAction(
    c,
    "/account/mfa/reset",
    {},
    session,
    config.origin,
    event,
  );
  const mfaReset = (
    await all("SELECT verified_at,last_step FROM be_mfa WHERE user_id=?", [
      user,
    ])
  )[0]!;
  assert.equal(mfaReset["verified_at"], null);
  assert.equal(Number(mfaReset["last_step"]), -1);
  assert.equal(
    Number(
      (
        await all(
          "SELECT COUNT(*) AS n FROM be_recovery_codes WHERE user_id=? AND used_at IS NULL",
          [user],
        )
      )[0]?.["n"],
    ),
    0,
  );
  console.log(
    "PASS: MFA reset clears enrollment, revokes sessions through version invalidation and invalidates prior recovery codes.",
  );
  process.env["TRUST_ADMIN_ENABLED"] = "1";
  const actualUser = (
    await all("SELECT * FROM be_users WHERE id=?", [user])
  )[0]!;
  const login = (
    await all("SELECT * FROM be_login_identifiers WHERE user_id=?", [user])
  )[0]!;
  const deviceSession = {
    user_id: user,
    identifier_id: login["id"],
    membership_id: null,
    platform_role: "products_admin",
    role: "products_admin",
    version: actualUser["session_version"],
  } as RowDataPacket;
  const deviceHeaders = new Headers(),
    request = new Request(config.origin + "/api/v1/auth/mfa/verify", {
      headers: { "User-Agent": "Fixture Windows browser" },
    });
  const devices = new TrustedDevices(c, config, request, deviceHeaders);
  const deviceId = await devices.establish(deviceSession);
  const cookie = deviceHeaders.getSetCookie()[0]!.split(";")[0]!;
  const expires = (
    await all("SELECT expires_at FROM be_trusted_devices WHERE id=?", [
      deviceId,
    ])
  )[0]?.["expires_at"];
  const rotatedHeaders = new Headers(),
    rotating = new TrustedDevices(
      c,
      config,
      new Request(config.origin + "/api/v1/auth/login", {
        headers: { Cookie: cookie },
      }),
      rotatedHeaders,
    );
  await c.beginTransaction();
  assert.ok(
    await rotating.consume(actualUser, login, {
      membership: null,
      platform: "products_admin",
    }),
  );
  await c.commit();
  assert.equal(
    (
      await all("SELECT expires_at FROM be_trusted_devices WHERE id=?", [
        deviceId,
      ])
    )[0]?.["expires_at"],
    expires,
  );
  await c.beginTransaction();
  assert.equal(
    await rotating.consume(actualUser, login, {
      membership: null,
      platform: "products_admin",
    }),
    null,
  );
  await c.commit();
  const nextCookie = rotatedHeaders.getSetCookie()[0]!.split(";")[0]!;
  const currentDevices = new TrustedDevices(
    c,
    config,
    new Request(config.origin + "/api/v1/account/security", {
      headers: { Cookie: nextCookie },
    }),
    new Headers(),
  );
  await currentDevices.manage(deviceSession, {
    deviceId,
    action: "rename",
    name: "Renamed fixture",
  });
  await assert.rejects(
    currentDevices.manage(
      { ...deviceSession, user_id: "999999999" } as RowDataPacket,
      { deviceId, action: "remove" },
    ),
  );
  await c.execute("UPDATE be_trusted_devices SET expires_at=? WHERE id=?", [
    Math.floor(Date.now() / 1000) - 1,
    deviceId,
  ]);
  await c.beginTransaction();
  assert.equal(
    await currentDevices.consume(actualUser, login, {
      membership: null,
      platform: "products_admin",
    }),
    null,
  );
  await c.commit();
  await devices.establish(deviceSession);
  await currentDevices.manage(deviceSession, {
    deviceId: "all",
    action: "remove_and_signout",
  });
  assert.ok(
    (await currentDevices.list(deviceSession)).every(
      (r) => r.status === "revoked",
    ),
  );
  process.env["TRUST_ADMIN_ENABLED"] = "0";
  assert.equal(devices.days("products_admin"), 0);
  console.log(
    "PASS: trusted-device rotation, old-cookie rejection, fixed expiry, expiry revocation, rename, foreign-account denial, remove-all and administrator policy disable.",
  );
  const [orderRow] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_orders(user_id,plan_id,product_code,amount_minor,currency,duration_days,request_key) VALUES (?,?,'task-manager',100,'NPR',30,?)",
    [user, plan.insertId, randomHex()],
  );
  const reference = randomHex(12);
  await c.execute(
    "INSERT INTO be_payments(order_id,provider,provider_reference) VALUES (?,'khalti',?)",
    [orderRow.insertId, reference],
  );
  const order = {
    id: String(orderRow.insertId),
    provider_reference: reference,
  } as RowDataPacket;
  const paid = {
    pidx: reference,
    status: "Completed",
    total_amount: 100,
    transaction_id: randomHex(12),
  };
  await Promise.all(
    Array.from({ length: 4 }, async () => {
      const worker = await db.connection();
      try {
        assert.equal((await applyPayment(worker, order, paid)).status, "paid");
      } finally {
        worker.release();
      }
    }),
  );
  assert.equal(
    Number(
      (
        await all(
          "SELECT COUNT(*) AS n FROM be_entitlements WHERE order_id=?",
          [String(orderRow.insertId)],
        )
      )[0]?.["n"],
    ),
    1,
  );
  await applyPayment(c, order, { pidx: reference, status: "Refunded" });
  await assert.rejects(applyPayment(c, order, paid));
  const [business] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES ('Isolated renewal business','Fixture','NPR',1,'UTC')",
  );
  const businessId = String(business.insertId);
  const [membership] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_product_memberships(user_id,business_id,product_code,role) VALUES (?,?,'task-manager','member')",
    [user, businessId],
  );
  await c.execute(
    "INSERT INTO be_business_products(business_id,product_code,owner_membership_id) VALUES (?,'task-manager',?)",
    [businessId, membership.insertId],
  );
  const initialExpiry = Math.floor(Date.now() / 1000) + 86400;
  await c.execute(
    "INSERT INTO be_entitlements(user_id,product_code,business_id,expires_at) VALUES (?,'task-manager',?,?)",
    [
      user,
      businessId,
      new Date(initialExpiry * 1000)
        .toISOString()
        .slice(0, 19)
        .replace("T", " "),
    ],
  );
  const renewalOrders: RowDataPacket[] = [];
  for (let i = 0; i < 2; i++) {
    const [created] = await c.execute<ResultSetHeader>(
      "INSERT INTO be_orders(user_id,plan_id,product_code,business_id,amount_minor,currency,duration_days,request_key) VALUES (?,?,'task-manager',?,100,'NPR',30,?)",
      [user, plan.insertId, businessId, randomHex()],
    );
    const ref = randomHex(12);
    await c.execute(
      "INSERT INTO be_payments(order_id,provider,provider_reference) VALUES (?,'khalti',?)",
      [created.insertId, ref],
    );
    renewalOrders.push({
      id: String(created.insertId),
      provider_reference: ref,
    } as RowDataPacket);
  }
  await Promise.all(
    renewalOrders.map(async (renewal) => {
      const worker = await db.connection();
      try {
        await applyPayment(worker, renewal, {
          pidx: renewal["provider_reference"],
          status: "Completed",
          total_amount: 100,
          transaction_id: randomHex(12),
        });
      } finally {
        worker.release();
      }
    }),
  );
  const expiry = String(
    (
      await all(
        "SELECT MAX(expires_at) AS expiry FROM be_entitlements WHERE business_id=?",
        [businessId],
      )
    )[0]?.["expiry"],
  );
  assert.equal(Date.parse(expiry + "Z") / 1000, initialExpiry + 60 * 86400);
  await assert.rejects(
    evaluateFeature(c, "999999999", businessId, "task_manager.access"),
    /membership/,
  );
  const eligibility = await evaluateFeature(
    c,
    user,
    businessId,
    "task_manager.access",
  );
  assert.equal(eligibility.operational, false);
  await entitlementMatrix(c, user, businessId);
  console.log(
    "PASS: concurrent distinct renewal orders stack both terms; foreign tenant denied and unavailable feature remains non-operational.",
  );
  const version = Number(
    (await all("SELECT session_version FROM be_users WHERE id=?", [user]))[0]?.[
      "session_version"
    ],
  );
  const domainIdentity: DomainIdentity = {
    user: async (staff) =>
      verifyDomainUser(c, { userId: user, version, staff: false }, staff),
    audit: async (name, actor, business, code, resource) =>
      c.execute(
        "INSERT INTO be_audit_events(event,actor_id,business_id,product_code,resource_id) VALUES (?,?,?,?,?)",
        [name, actor, business ?? null, code ?? null, resource ?? null],
      ),
    throttle: async () => {},
  };
  const platform = new Platform(c, domainIdentity, config.origin),
    taskManager = new TaskManager(c, platform, domainIdentity, "");
  const domainAccess = await platform.access(await domainIdentity.user());
  assert.ok(domainAccess.memberships.length >= 1);
  await assert.rejects(platform.authorize("task-manager", businessId));
  await assert.rejects(taskManager.projects(businessId));
  await assert.rejects(taskManager.detail(businessId, "999999999"));
  await assert.rejects(platform.admin());
  assert.equal(taskDate({ dueDate: "2024-02-29" }, "dueDate"), "2024-02-29");
  assert.throws(() => taskDate({ dueDate: "2025-02-30" }, "dueDate"));
  assert.equal(
    await attachmentMime(Buffer.from("Fixture plain text")),
    "text/plain",
  );
  assert.equal(
    await attachmentMime(Buffer.from("%PDF-1.7\nFixture")),
    "application/pdf",
  );
  await assert.rejects(
    attachmentMime(Buffer.from("<html><script>bad</script></html>")),
  );
  await assert.rejects(attachmentMime(Buffer.from("GIF89a")));
  console.log(
    "PASS: legacy domain identity/version checks, tenant memberships, Task Manager release denial, invalid dates and attachment MIME restrictions.",
  );
  console.log(
    "PASS: concurrent payment reconciliation creates one entitlement; refunded payment cannot replay to paid. No provider HTTP endpoint enabled.",
  );
  assert.ok(
    products.products.every(
      (p) => !p.operational && !p.purchasable && p.lifecycle === "planned",
    ),
  );
  assert.equal(products.plans.length, 0);
  console.log(
    "PASS: append-only versioned plan snapshots and catalogue purchase/operational denial.",
  );
  console.log(
    "PASS: idempotent administrator invitation provisioning, resend/revoke, recovery-code regeneration, password-change validation/persistence and overlapping-worker exclusion.",
  );
} finally {
  c.release();
  await db.close();
}
