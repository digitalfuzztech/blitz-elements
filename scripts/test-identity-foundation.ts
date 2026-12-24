import assert from "node:assert/strict";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { identityAction } from "../src/backend/identity.ts";
import { enqueue, deliverOne } from "../src/backend/mail.ts";
import {
  randomHex,
  digest,
  passwordVerify,
  seal,
  open,
} from "../src/backend/crypto.ts";
import type { RowDataPacket, ResultSetHeader } from "mysql2/promise";
import { readFile, writeFile, mkdtemp, rm, rmdir } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
const config = testConfiguration();
const temporary = await mkdtemp(join(tmpdir(), "blitz-ts-target-"));
try {
  const original = JSON.parse(
    await readFile(process.env["TEST_ENV_FILE"]!, "utf8"),
  ) as Record<string, string>;
  for (const change of [
    { DB_NAME: "blitz-new-dev-testing" },
    { APP_ENV: "production" },
    { DB_HOST: "remote.invalid" },
    { DB_NAME: "other_owner" },
  ]) {
    const file = join(temporary, "rejected.json");
    await writeFile(file, JSON.stringify({ ...original, ...change }));
    assert.throws(() => testConfiguration(file), /Test configuration/);
  }
} finally {
  await rm(join(temporary, "rejected.json"), { force: true });
  await rmdir(temporary);
}
process.env["MFA_ENCRYPTION_KEY"] = Buffer.alloc(32, 7).toString("base64");
process.env["MAIL_TRANSPORT"] = "spool";
const db = database(config);
const c = await db.connection();
const read = async (sql: string, args: (string | number)[] = []) => {
  const [r] = await c.execute<RowDataPacket[]>(sql, args);
  return r;
};
const events = async (name: string, user: string) =>
  c.execute(
    "INSERT INTO be_security_events(id,user_id,event,result,correlation_id) VALUES (?,?,?,'success',?)",
    [randomHex(16), user, name, randomHex(12)],
  );
const scope = async (_connection: unknown, identifier: RowDataPacket) => {
  const roles = await read(
    "SELECT role FROM be_platform_roles WHERE user_id=? AND enabled=1",
    [String(identifier["user_id"])],
  );
  assert.equal(roles.length, 1);
  assert.equal(roles[0]?.["role"], "products_admin");
  return { platform: "products_admin" };
};
try {
  const raw = randomHex();
  const email = `activation-${randomHex(6)}@example.invalid`;
  const [created] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,'Invitation fixture','not-activated','pending')",
    [email],
  );
  const user = String(created.insertId);
  await c.execute("INSERT INTO be_contacts(user_id,email) VALUES (?,?)", [
    user,
    email,
  ]);
  const [identifier] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
    [email, user],
  );
  await c.execute(
    "INSERT INTO be_platform_roles(user_id,role) VALUES (?,'products_admin')",
    [user],
  );
  await c.execute(
    "INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,token_hash,expires_at) VALUES (?,?,?,?,'products_admin',?,?)",
    [
      randomHex(16),
      user,
      identifier.insertId,
      email,
      digest(raw),
      Math.floor(Date.now() / 1000) + 3600,
    ],
  );
  const password = "Isolated-password-" + randomHex(8);
  await identityAction(
    c,
    "/auth/activate",
    { token: raw, password },
    config.origin,
    scope,
    events,
  );
  await assert.rejects(
    identityAction(
      c,
      "/auth/activate",
      { token: raw, password },
      config.origin,
      scope,
      events,
    ),
    /invalid or expired/,
  );
  const activated = (
    await read("SELECT password_hash,status FROM be_users WHERE id=?", [user])
  )[0]!;
  assert.equal(activated["status"], "active");
  assert.ok(await passwordVerify(String(activated["password_hash"]), password));
  const ownerEmail = `pending-owner-${randomHex(6)}@example.invalid`;
  const [pendingOwner] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_users(email,name,password_hash,status) VALUES (?,'Pending owner','not-activated','pending')",
    [ownerEmail],
  );
  const ownerId = String(pendingOwner.insertId);
  await c.execute("INSERT INTO be_contacts(user_id,email) VALUES (?,?)", [
    ownerId,
    ownerEmail,
  ]);
  const [ownerIdentifier] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_login_identifiers(identifier,user_id,kind) VALUES (?,?,'email')",
    [ownerEmail, ownerId],
  );
  await c.execute("INSERT INTO be_pending_owners(user_id) VALUES (?)", [
    ownerId,
  ]);
  const ownerToken = randomHex();
  await c.execute(
    "INSERT INTO be_identity_invitations(id,user_id,identifier_id,recipient,role,issuer_id,token_hash,expires_at) VALUES (?,?,?,?,'main_owner',?,?,?)",
    [
      randomHex(16),
      ownerId,
      ownerIdentifier.insertId,
      ownerEmail,
      user,
      digest(ownerToken),
      Math.floor(Date.now() / 1000) + 3600,
    ],
  );
  await identityAction(
    c,
    "/auth/activate",
    { token: ownerToken, password },
    config.origin,
    scope,
    events,
  );
  assert.equal(
    (
      await read("SELECT status FROM be_pending_owners WHERE user_id=?", [
        ownerId,
      ])
    )[0]?.["status"],
    "activated",
  );
  assert.equal(
    (
      await read(
        "SELECT COUNT(*) AS n FROM be_admin_notifications WHERE user_id=? AND title='Owner invitation accepted'",
        [user],
      )
    )[0]?.["n"],
    "1",
  );
  assert.equal(
    (
      await read("SELECT COUNT(*) AS n FROM be_memberships WHERE user_id=?", [
        ownerId,
      ])
    )[0]?.["n"],
    "0",
    "acceptance must not silently finish business onboarding",
  );
  console.log(
    "PASS: pending owner activation notifies the issuer while business onboarding remains pending.",
  );
  await identityAction(
    c,
    "/auth/forgot-password",
    { identifier: email },
    config.origin,
    scope,
    events,
  );
  assert.equal(
    (
      await read(
        "SELECT * FROM be_identity_resets WHERE user_id=? AND used_at IS NULL",
        [user],
      )
    ).length,
    1,
  );
  const mfaCipher = await seal(
    "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
    process.env["MFA_ENCRYPTION_KEY"]!,
  );
  await c.execute(
    "INSERT INTO be_mfa(user_id,secret_cipher,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
    [user, mfaCipher],
  );
  let recoveryToken = "";
  for (const job of await read(
    "SELECT payload_cipher FROM be_security_outbox WHERE payload_cipher IS NOT NULL ORDER BY available_at DESC LIMIT 50",
  )) {
    const payload = JSON.parse(
      await open(
        String(job["payload_cipher"]),
        process.env["MFA_ENCRYPTION_KEY"]!,
      ),
    ) as { to: string; subject: string; body: string };
    if (
      payload.to === email &&
      payload.subject === "Blitz Elements account recovery"
    )
      recoveryToken = payload.body.split("#token=")[1] ?? "";
  }
  assert.match(recoveryToken, /^[a-f0-9]{64}$/);
  const resetData = {
    token: recoveryToken,
    password: "Recovered-fixture-password",
  };
  await identityAction(
    c,
    "/auth/reset-password",
    resetData,
    config.origin,
    scope,
    events,
  );
  await assert.rejects(
    identityAction(
      c,
      "/auth/reset-password",
      resetData,
      config.origin,
      scope,
      events,
    ),
    /invalid or expired/,
  );
  assert.equal(
    (
      await read("SELECT secret_cipher FROM be_mfa WHERE user_id=?", [user])
    )[0]?.["secret_cipher"],
    mfaCipher,
  );
  const contactToken = randomHex();
  await c.execute(
    "INSERT INTO be_tokens(user_id,kind,token_hash,expires_at) VALUES (?,'contact',?,DATE_ADD(UTC_TIMESTAMP(),INTERVAL 30 MINUTE))",
    [user, digest(contactToken)],
  );
  await identityAction(
    c,
    "/auth/verify-contact",
    { token: contactToken },
    config.origin,
    scope,
    events,
  );
  await assert.rejects(
    identityAction(
      c,
      "/auth/verify-contact",
      { token: contactToken },
      config.origin,
      scope,
      events,
    ),
    /invalid or expired/,
  );
  console.log(
    "PASS: recovery reset consumes token once and preserves existing MFA ciphertext; contact verification token is single-use.",
  );
  // Isolate worker tests from recovery jobs without deleting their payloads.
  await c.execute(
    "UPDATE be_security_outbox SET available_at=? WHERE status='pending'",
    [Math.floor(Date.now() / 1000) + 600],
  );
  const job = await enqueue(
    c,
    "queue@example.invalid",
    "Queue fixture",
    "No real SMTP delivery",
  );
  await deliverOne(c, process.env, async () => {
    throw Error("controlled SMTP outage");
  });
  const retry = (
    await read(
      "SELECT status,attempts,payload_cipher FROM be_security_outbox WHERE id=?",
      [job],
    )
  )[0]!;
  assert.equal(retry["status"], "pending");
  assert.equal(Number(retry["attempts"]), 1);
  assert.ok(retry["payload_cipher"]);
  await c.execute("UPDATE be_security_outbox SET available_at=? WHERE id=?", [
    0,
    job,
  ]);
  await deliverOne(c, process.env, async (mail, id) => {
    assert.equal(id, job);
    assert.equal(mail.to, "queue@example.invalid");
  });
  const delivered = (
    await read(
      "SELECT status,payload_cipher FROM be_security_outbox WHERE id=?",
      [job],
    )
  )[0]!;
  assert.equal(delivered["status"], "delivered");
  assert.equal(delivered["payload_cipher"], null);
  assert.equal(
    (
      await read("SELECT outcome FROM be_mail_attempts WHERE outbox_id=?", [
        job,
      ])
    ).length,
    2,
  );
  const permissions = await read(
    "SELECT permission FROM be_platform_role_permissions WHERE role='internal_admin'",
  );
  assert.ok(
    permissions.some((r) => r["permission"] === "platform.internal.view"),
  );
  assert.ok(
    !permissions.some((r) => r["permission"] === "platform.subscribers.manage"),
  );
  assert.ok((await read("SELECT code FROM be_products")).length >= 4);
  await assert.rejects(
    c.execute(
      "INSERT INTO be_contacts(user_id,email) VALUES (999999999,'invalid@example.invalid')",
    ),
  );
  console.log(
    "PASS: owner/production/remote test targets denied; activation single-use and PHP-compatible password; recovery persistence; real queue retry, delivery, encrypted payload cleanup and attempt history; seed role separation and foreign-key rejection.",
  );
} finally {
  c.release();
  await db.close();
}
