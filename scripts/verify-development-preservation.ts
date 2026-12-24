import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { createHash } from "node:crypto";
import { createConnection, type RowDataPacket } from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
import { verifySchema } from "./verify-native-schema.ts";
import { migrationPlan } from "../src/backend/migrations.ts";
import { open } from "../src/backend/crypto.ts";
async function main() {
  assert.ok(
    process.platform === "win32" &&
      process.argv.includes("--verify-approved-cutover"),
  );
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const env = JSON.parse(readFileSync(join(root, "native/owner.json"), "utf8"));
  const proof = JSON.parse(
    readFileSync(join(root, "consolidation/preservation-result.json"), "utf8"),
  );
  const config = configuration(env);
  assert.ok(
    config.localDevelopment &&
      config.developmentCheckout &&
      proof.database === config.database,
  );
  const backupManifest = JSON.parse(
    readFileSync(join(proof.verifiedBackup, "../verification.json"), "utf8"),
  );
  assert.match(
    backupManifest.restoreDatabase,
    /^blitz_consolidation_restore_\d{14}_[a-f0-9]{8}$/,
  );
  const options = {
    ...config.connection,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
  };
  const primary = await createConnection(options),
    backup = await createConnection({
      ...options,
      database: backupManifest.restoreDatabase,
    });
  const q = async (
    c: typeof primary,
    sql: string,
    args: (string | number)[] = [],
  ) => (await c.execute<RowDataPacket[]>(sql, args))[0];
  const hash = (r: RowDataPacket) =>
    createHash("sha256").update(JSON.stringify(r)).digest("hex");
  try {
    const [selected] = await q(
      primary,
      "SELECT DATABASE() AS db,@@basedir AS base",
    );
    assert.ok(
      selected?.["db"] === config.database &&
        String(selected["base"])
          .replaceAll("\\", "/")
          .toLowerCase()
          .startsWith("c:/xampp/mysql"),
    );
    if (process.argv.includes("--normalize-new-plan-labels")) {
      await primary.beginTransaction();
      await primary.execute(
        "UPDATE be_plans SET name=? WHERE id=? AND amount_minor=10000 AND currency='NPR' AND duration_days=30",
        ["Manual development plan · NPR 100 / 30 days", proof.newIds.plan],
      );
      await primary.execute(
        "UPDATE be_mock_plan_policy SET label=? WHERE plan_id=?",
        ["Authorized manual development · non-charging", proof.newIds.plan],
      );
      await primary.commit();
    }
    await primary.query("SET SESSION TRANSACTION READ ONLY");
    await primary.query("START TRANSACTION READ ONLY");
    await backup.query("SET SESSION TRANSACTION READ ONLY");
    await backup.query("START TRANSACTION READ ONLY");
    const tables = await q(backup, "SHOW TABLES");
    let checked = 0;
    for (const row of tables) {
      const t = String(Object.values(row)[0]);
      assert.match(t, /^be_[a-z0-9_]+$/);
      if (
        [
          "be_schema_migrations",
          "be_rate_limits",
          "be_browser_sessions",
          "be_security_outbox",
          "be_mail_attempts",
        ].includes(t)
      )
        continue;
      const before = await q(backup, `SELECT * FROM ${t}`),
        after = new Set((await q(primary, `SELECT * FROM ${t}`)).map(hash));
      assert.ok(
        before.every((r) => after.has(hash(r))),
        "Preexisting primary record preservation failed",
      );
      checked += before.length;
    }
    const plan = await migrationPlan(),
      ledger = await q(primary, "SELECT * FROM be_schema_migrations");
    assert.equal(ledger.length, 16);
    assert.ok(
      plan.every((p) =>
        ledger.some(
          (r) =>
            r["version"] === p.version &&
            r["checksum"] === p.checksum &&
            r["completed_at"],
        ),
      ),
    );
    await verifySchema(
      primary as unknown as Parameters<typeof verifySchema>[0],
      plan.flatMap((p) => p.statements),
    );
    const sourceEnv = JSON.parse(
      readFileSync(join(root, "phase3/development.json"), "utf8"),
    );
    const source = await createConnection({
      ...options,
      database: "blitz_phase3_test",
    });
    try {
      await source.query("SET SESSION TRANSACTION READ ONLY");
      await source.query("START TRANSACTION READ ONLY");
      const email = env.BLITZ_PHASE31_SMTP_RECIPIENTS;
      const [a] = await q(
        primary,
        "SELECT u.password_hash,m.secret_cipher FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.email=?",
        [email],
      );
      const [b] = await q(
        source,
        "SELECT u.password_hash,m.secret_cipher FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.email=?",
        [email],
      );
      assert.ok(a && b);
      assert.equal(a["password_hash"], b["password_hash"]);
      assert.equal(
        await open(String(a["secret_cipher"]), env.MFA_ENCRYPTION_KEY),
        await open(String(b["secret_cipher"]), sourceEnv.MFA_ENCRYPTION_KEY),
      );
      const [e] = await q(
        primary,
        "SELECT expires_at FROM be_entitlements WHERE id=?",
        [proof.newIds.entitlement],
      );
      assert.equal(e?.["expires_at"], proof.originalExpiry);
      assert.equal(
        (
          await q(primary, "SELECT id FROM be_orders WHERE user_id=?", [
            proof.newIds.user,
          ])
        ).length,
        1,
      );
      assert.equal(
        (
          await q(primary, "SELECT id FROM be_auth_sessions WHERE user_id=?", [
            proof.newIds.user,
          ])
        ).length,
        0,
      );
      const result = {
        qaMailHistoryRecords: await (async () => {
          let count = 0;
          const qa = await q(
            source,
            "SELECT mc.id FROM be_mock_checkouts mc JOIN be_orders o ON o.id=mc.order_id JOIN be_users u ON u.id=o.user_id WHERE u.email=? AND mc.customer_name='Authorized SMTP Acceptance'",
            [email],
          );
          for (const row of qa) {
            const [n] = await q(
              primary,
              "SELECT COUNT(*) AS n FROM be_audit_events WHERE actor_id=? AND resource_id LIKE ?",
              [proof.newIds.user, String(row["id"]) + "/%"],
            );
            count += Number(n?.["n"] ?? 0);
          }
          return count;
        })(),
        database: config.database,
        migrations: 16,
        originalRecordsReverified: checked,
        administratorRecordsUnchanged: true,
        subscriberPasswordIdenticalToSource: true,
        authenticatorSecretIdenticalToSource: true,
        originalExpiryUnchanged: true,
        qaPurchaseAbsent: true,
        noSourceSessionsImported: true,
        sourceReadOnly: true,
      };
      writeFileSync(
        join(root, "consolidation/final-preservation.json"),
        JSON.stringify(result, null, 2),
        { mode: 0o600 },
      );
      console.log(JSON.stringify(result, null, 2));
      await source.rollback();
    } finally {
      await source.end();
    }
  } finally {
    await primary.rollback();
    await backup.rollback();
    await primary.end();
    await backup.end();
  }
}
main().catch(() => {
  console.error(
    "Preservation verification failed; sensitive record details suppressed.",
  );
  process.exitCode = 1;
});
