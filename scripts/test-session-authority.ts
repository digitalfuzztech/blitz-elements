import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { request as playwrightRequest } from "playwright";
import { generate } from "otplib";
import type { ResultSetHeader } from "mysql2/promise";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { assertArtifactPort } from "./assert-artifact-port.ts";
import {
  passwordHash,
  seal,
  randomHex,
  digest,
} from "../src/backend/crypto.ts";
const config = testConfiguration(),
  db = database(config);
await assertArtifactPort(config.origin);
const c = await db.connection();
const password = "Authority-fixture-" + randomHex(8),
  key = Buffer.alloc(32, 7).toString("base64"),
  secret = "JBSWY3DPEHPK3PXPJBSWY3DPEHPK3PXP",
  suffix = randomHex(6),
  email = "authority-" + suffix + "@example.invalid",
  identifier = "member@fixture" + suffix + ".com";
let userId = "";
try {
  const [u] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_users(email,name,password_hash,status,email_verified_at) VALUES (?,'Authority fixture',?,'active',UTC_TIMESTAMP())",
    [email, await passwordHash(password)],
  );
  userId = String(u.insertId);
  await c.execute(
    "INSERT INTO be_contacts(user_id,email,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
    [userId, email],
  );
  const [b] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_businesses(name,business_type,currency,staff_count,timezone) VALUES ('Authority fixture','Fixture','NPR',1,'UTC')",
  );
  await c.execute(
    "INSERT INTO be_business_identity(business_id,namespace) VALUES (?,?)",
    [b.insertId, "fixture" + suffix + ".com"],
  );
  const [m] = await c.execute<ResultSetHeader>(
    "INSERT INTO be_memberships(user_id,business_id,role,status) VALUES (?,?,'manager','active')",
    [userId, b.insertId],
  );
  await c.execute(
    "INSERT INTO be_login_identifiers(identifier,user_id,kind,membership_id) VALUES (?,?,'business',?)",
    [identifier, userId, m.insertId],
  );
  await c.execute(
    "INSERT INTO be_mfa(user_id,secret_cipher,verified_at) VALUES (?,?,UTC_TIMESTAMP())",
    [userId, await seal(secret, key)],
  );
} finally {
  c.release();
}
const port = new URL(config.origin).port,
  child = spawn(process.execPath, [".output/server/index.mjs"], {
    env: {
      ...process.env,
      APP_ENV: "test",
      MFA_ENCRYPTION_KEY: key,
      HOST: "127.0.0.1",
      PORT: port,
      NITRO_HOST: "127.0.0.1",
      NITRO_PORT: port,
    },
    stdio: "ignore",
  });
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error("Artifact did not start.");
    try {
      await fetch(config.origin);
      ready = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  assert.ok(ready);
  const client = await playwrightRequest.newContext({ baseURL: config.origin });
  try {
    const send = async (path: string, data: object) => {
      const state = await (await client.get("/api/v1/auth/session")).json();
      return client.post("/api/v1" + path, {
        headers: { Origin: config.origin, "X-CSRF-Token": state.csrfToken },
        data,
      });
    };
    assert.equal(
      (await send("/auth/login", { identifier, password })).status(),
      200,
    );
    assert.equal(
      (
        await send("/auth/mfa/verify", { code: await generate({ secret }) })
      ).status(),
      200,
    );
    assert.equal(
      (await (await client.get("/api/v1/auth/session")).json()).context.role,
      "manager",
    );
    const mutation = await db.connection();
    try {
      await mutation.execute(
        "UPDATE be_memberships SET role='staff' WHERE user_id=?",
        [userId],
      );
    } finally {
      mutation.release();
    }
    assert.equal(
      (await (await client.get("/api/v1/auth/session")).json()).stage,
      "anonymous",
    );
    assert.equal((await client.get("/api/v1/auth/context")).status(), 401);
    const scenarios = [
      {
        name: "account suspension",
        change: "UPDATE be_users SET status='suspended' WHERE id=?",
        restore: "UPDATE be_users SET status='active' WHERE id=?",
      },
      {
        name: "user session-version change",
        change:
          "UPDATE be_users SET session_version=session_version+1 WHERE id=?",
        restore: "SELECT id FROM be_users WHERE id=?",
      },
      {
        name: "membership suspension",
        change: "UPDATE be_memberships SET status='suspended' WHERE user_id=?",
        restore: "UPDATE be_memberships SET status='active' WHERE user_id=?",
      },
      {
        name: "business suspension",
        change:
          "UPDATE be_business_identity SET status='suspended' WHERE business_id IN(SELECT business_id FROM be_memberships WHERE user_id=?)",
        restore:
          "UPDATE be_business_identity SET status='active' WHERE business_id IN(SELECT business_id FROM be_memberships WHERE user_id=?)",
      },
      {
        name: "absolute session expiry",
        change: "UPDATE be_auth_sessions SET expires_at=1 WHERE user_id=?",
        restore: "SELECT id FROM be_users WHERE id=?",
      },
      {
        name: "idle session expiry",
        change: "UPDATE be_auth_sessions SET last_seen=1 WHERE user_id=?",
        restore: "SELECT id FROM be_users WHERE id=?",
      },
      {
        name: "session revocation",
        change:
          "UPDATE be_auth_sessions SET revoked_at=UNIX_TIMESTAMP() WHERE user_id=?",
        restore: "SELECT id FROM be_users WHERE id=?",
      },
    ];
    for (const scenario of scenarios) {
      const fixture = await db.connection();
      const recovery = randomHex(12);
      try {
        await fixture.execute(
          "UPDATE be_memberships SET role='manager' WHERE user_id=?",
          [userId],
        );
        await fixture.execute(
          "INSERT INTO be_recovery_codes(user_id,code_hash) VALUES (?,?)",
          [userId, digest(recovery)],
        );
      } finally {
        fixture.release();
      }
      assert.equal(
        (await send("/auth/login", { identifier, password })).status(),
        200,
        scenario.name + " password",
      );
      assert.equal(
        (await send("/auth/mfa/verify", { code: recovery })).status(),
        200,
        scenario.name + " second factor",
      );
      const operation = await db.connection();
      try {
        await operation.execute(scenario.change, [userId]);
        assert.equal(
          (await (await client.get("/api/v1/auth/session")).json()).stage,
          "anonymous",
          scenario.name,
        );
        assert.equal(
          (await client.get("/api/v1/account/context")).status(),
          401,
          scenario.name + " context denied",
        );
      } finally {
        await operation.execute(scenario.restore, [userId]);
        operation.release();
      }
    }
    console.log(
      "PASS: real Node artifact invalidates authenticated sessions on role/version changes, account/member/business suspension, absolute/idle expiry and revocation; fresh logins require real password plus single-use MFA.",
    );
  } finally {
    await client.dispose();
  }
} finally {
  child.kill();
  if (child.exitCode === null) await once(child, "exit");
  await db.close();
}
