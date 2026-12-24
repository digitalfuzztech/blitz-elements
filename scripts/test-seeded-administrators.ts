import { loadEnvironment } from "../src/backend/environment.mjs";
import { configuration } from "../src/backend/config.ts";
import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium } from "playwright";
import { generate } from "otplib";
import type { RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { assertArtifactPort } from "./assert-artifact-port.ts";
import { database } from "../src/backend/database.ts";
import { seedDatabase } from "../src/backend/seeding.ts";
import { updateInvitation } from "../src/backend/provisioning.ts";
import { open, randomHex } from "../src/backend/crypto.ts";

// Only explicitly isolated capture databases may exercise seeded activation.
loadEnvironment();
const baseConfig = testConfiguration();
const config = configuration({
  ...baseConfig.environment,
  INTERNAL_ADMIN_EMAIL: "seeded-internal-" + randomHex(6) + "@example.invalid",
  PRODUCTS_ADMIN_EMAIL: "seeded-products-" + randomHex(6) + "@example.invalid",
});
await assertArtifactPort(config.origin);
const db = database(config),
  c = await db.connection();
const child = spawn(process.execPath, [".output/server/index.mjs"], {
  env: { ...process.env, HOST: "127.0.0.1", PORT: new URL(config.origin).port },
  stdio: "ignore",
});
const browser = await chromium.launch();
try {
  for (let i = 0; ; i++) {
    try {
      await fetch(config.origin);
      break;
    } catch {
      if (i === 99) throw Error("Isolated artifact did not start.");
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  await c.execute("DELETE FROM be_rate_limits");
  await seedDatabase(c, config);
  for (const [key, role] of [
    ["INTERNAL_ADMIN_EMAIL", "internal_admin"],
    ["PRODUCTS_ADMIN_EMAIL", "products_admin"],
  ]) {
    const email = config.environment[key!]!;
    const [users] = await c.execute<RowDataPacket[]>(
      "SELECT id,status FROM be_users WHERE email=?",
      [email],
    );
    assert.equal(users.length, 1);
    assert.equal(
      users[0]!["status"],
      "pending",
      "Run once against freshly seeded isolated administrators.",
    );
    const id = users[0]!["id"];
    const [invitations] = await c.execute<RowDataPacket[]>(
      "SELECT id FROM be_identity_invitations WHERE user_id=? AND accepted_at IS NULL AND revoked_at IS NULL",
      [id],
    );
    await updateInvitation(
      c,
      String(invitations[0]!["id"]),
      "resend",
      config.origin,
    );
    const [jobs] = await c.execute<RowDataPacket[]>(
      "SELECT payload_cipher FROM be_security_outbox WHERE status='pending' AND payload_cipher IS NOT NULL ORDER BY available_at DESC",
    );
    let token = "";
    for (const job of jobs) {
      const payload = JSON.parse(
        await open(
          String(job["payload_cipher"]),
          config.environment["MFA_ENCRYPTION_KEY"]!,
        ),
      );
      if (payload.invitationId === invitations[0]!["id"])
        token = String(payload.body).split("#token=")[1] ?? "";
    }
    assert.match(token, /^[a-f0-9]{64}$/);
    const context = await browser.newContext(),
      page = await context.newPage();
    await page.addInitScript("globalThis.__name = fn => fn;");
    await page.goto(config.origin + "/login");
    const api = async (path: string, data: Record<string, unknown>) =>
      page.evaluate(
        async ({ path, data }) => {
          const s = await (await fetch("/api/v1/auth/session")).json();
          const r = await fetch("/api/v1" + path, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-Token": s.csrfToken,
            },
            body: JSON.stringify(data),
          });
          return { status: r.status, body: await r.json() };
        },
        { path, data },
      );
    const password = "Isolated-seed-" + randomHex(14);
    assert.equal(
      (await api("/auth/activate", { token, password })).status,
      200,
    );
    const login = await api("/auth/login", { identifier: email, password });
    assert.equal(login.status, 200);
    assert.equal(login.body.stage, "enroll");
    const setup = await api("/auth/mfa/enroll", {});
    assert.equal(setup.status, 200);
    const verified = await api("/auth/mfa/verify", {
      code: await generate({ secret: setup.body.manualKey }),
    });
    assert.equal(verified.status, 200);
    assert.equal(verified.body.context.role, role);
    assert.equal(verified.body.recoveryCodes.length, 10);
    const snapshot = async () => {
      const [r] = await c.execute<RowDataPacket[]>(
        "SELECT u.*,m.secret_cipher,m.verified_at FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.id=?",
        [id],
      );
      const [sessions] = await c.execute<RowDataPacket[]>(
        "SELECT * FROM be_auth_sessions WHERE user_id=? ORDER BY id",
        [id],
      );
      return JSON.stringify([r, sessions]);
    };
    const before = await snapshot();
    await seedDatabase(c, config);
    assert.equal(
      await snapshot(),
      before,
      "Seed must preserve activated credentials, MFA and sessions.",
    );
    await context.close();
  }
  console.log(
    "PASS: both seeded administrators activate through the normal invitation API, establish permanent passwords, enroll mandatory MFA, receive recovery codes and retain credentials/MFA/sessions across seed reruns. Isolated capture only.",
  );
} finally {
  await browser.close();
  if (child.exitCode === null) {
    child.kill();
    await once(child, "exit");
  }
  c.release();
  await db.close();
}
