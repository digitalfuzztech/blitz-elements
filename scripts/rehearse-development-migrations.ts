import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join, dirname, relative, isAbsolute } from "node:path";
import { createHash } from "node:crypto";
import { createConnection, type RowDataPacket } from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
import { applyMigrations, migrationPlan } from "../src/backend/migrations.ts";

let stage = "backup validation";
async function main() {
  const arg = process.argv.find((v) => v.startsWith("--verified-backup="));
  if (
    process.platform !== "win32" ||
    !arg ||
    !process.argv.includes("--isolated-rehearsal-approved")
  )
    throw Error("Explicit isolated restore rehearsal required.");
  const file = arg.slice("--verified-backup=".length);
  const base = join(
    process.env["LOCALAPPDATA"]!,
    "BlitzElements/consolidation/backups",
  );
  const rel = relative(base, file);
  assert.ok(
    rel && !rel.startsWith("..") && !isAbsolute(rel),
    "Verified private backup path required.",
  );
  const proof = JSON.parse(readFileSync(file, "utf8"));
  assert.ok(
    proof.primary === "blitz-new-dev-testing" &&
      proof.restorationVerified &&
      proof.primaryUnchanged,
  );
  const target = String(proof.restoreDatabase);
  assert.match(target, /^blitz_consolidation_restore_\d{14}_[a-f0-9]{8}$/);
  const dump = readFileSync(String(proof.backup));
  assert.equal(createHash("sha256").update(dump).digest("hex"), proof.sha256);
  stage = "configuration validation";
  const env = JSON.parse(
    readFileSync(
      join(process.env["LOCALAPPDATA"]!, "BlitzElements/native/owner.json"),
      "utf8",
    ),
  );
  const config = configuration(env);
  assert.ok(
    config.mode === "development" &&
      config.localDevelopment &&
      config.database === "blitz-new-dev-testing" &&
      config.connection.host === "127.0.0.1" &&
      config.connection.port === 3306,
  );
  const options = {
    ...config.connection,
    database: target,
    dateStrings: true,
    supportBigNumbers: true,
    bigNumberStrings: true,
    multipleStatements: false,
  };
  stage = "isolated connection";
  const c = await createConnection(options);
  const q = async (sql: string) => {
    const [rows] = await c.query<RowDataPacket[]>(sql);
    return rows;
  };
  try {
    const [identity] = await q(
      "SELECT DATABASE() AS db,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
    );
    const normal = (v: unknown) =>
      String(v).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
    assert.ok(
      identity?.["db"] === target &&
        identity["version"] === "10.4.32-MariaDB" &&
        normal(identity["base"]) === "c:/xampp/mysql" &&
        normal(identity["data"]) === "c:/xampp/mysql/data" &&
        Number(identity["port"]) === 3306,
    );
    stage = "ledger and additive SQL validation";
    const ledger = await q(
      "SELECT version,checksum,completed_at FROM be_schema_migrations ORDER BY version",
    );
    const plan = await migrationPlan();
    stage = "restore ledger count (expected 14; actual " + ledger.length + ")";
    assert.equal(ledger.length, 14);
    const pending = plan.filter(
      (file) => !ledger.some((row) => row["version"] === file.version),
    );
    stage = "pending versions validation";
    assert.deepEqual(
      pending.map((file) => file.version),
      ["015_mock_purchase_onboarding.sql", "016_onboarding_delivery.sql"],
    );
    stage = "additive statement validation";
    assert.ok(
      pending.every((file) =>
        file.statements.every((sql) =>
          /^CREATE TABLE be_[a-z0-9_]+ \(/.test(sql),
        ),
      ),
    );
    const tables = (await q("SHOW TABLES")).map((row) =>
      String(Object.values(row)[0]),
    );
    const snapshot = async () => {
      const rows: Record<string, string> = {};
      for (const table of tables.filter(
        (name) => name !== "be_schema_migrations",
      )) {
        assert.match(table, /^be_[a-z0-9_]+$/);
        const data = await q("SELECT * FROM `" + table + "`");
        const ddl = await q("SHOW CREATE TABLE `" + table + "`");
        rows[table] = createHash("sha256")
          .update(
            JSON.stringify({
              schema: ddl[0]?.["Create Table"],
              records: data
                .map((row) =>
                  createHash("sha256")
                    .update(JSON.stringify(row))
                    .digest("hex"),
                )
                .sort(),
            }),
          )
          .digest("hex");
      }
      return rows;
    };
    const before = await snapshot();
    const client = c as unknown as Parameters<typeof applyMigrations>[0];
    stage = "native migration execution";
    await applyMigrations(client);
    await applyMigrations(client);
    stage = "preservation verification";
    assert.deepEqual(
      await snapshot(),
      before,
      "Original restored records, hashes, MFA and schema must stay intact.",
    );
    const updated = await q(
      "SELECT version,checksum,completed_at FROM be_schema_migrations ORDER BY version",
    );
    assert.equal(updated.length, 16);
    assert.ok(
      plan.every((file) =>
        updated.some(
          (row) =>
            row["version"] === file.version &&
            row["checksum"] === file.checksum &&
            row["completed_at"],
        ),
      ),
    );
    const created = (await q("SHOW TABLES"))
      .map((row) => String(Object.values(row)[0]))
      .filter((name) => !tables.includes(name));
    assert.equal(created.length, 8);
    for (const table of created) {
      assert.match(table, /^be_[a-z0-9_]+$/);
      assert.equal(
        Number(
          (await q("SELECT COUNT(*) AS count FROM `" + table + "`"))[0]?.[
            "count"
          ],
        ),
        0,
      );
    }
    const owner = await createConnection(config.connection);
    try {
      await owner.query("SET SESSION TRANSACTION READ ONLY");
      await owner.query("START TRANSACTION READ ONLY");
      const [rows] = await owner.query<RowDataPacket[]>(
        "SELECT version FROM be_schema_migrations",
      );
      assert.equal(rows.length, 14);
      await owner.rollback();
    } finally {
      await owner.end();
    }
    const result = {
      restoreDatabase: target,
      fromMigrations: 14,
      toMigrations: 16,
      originalRestoredTablesPreserved: true,
      newTables: created,
      allNewTablesEmpty: true,
      rerunSafe: true,
      primaryStillAt14: true,
      noSubscriberTransferred: true,
      backupFileUnchanged: true,
    };
    writeFileSync(
      join(dirname(file), "migration-rehearsal.json"),
      JSON.stringify(result, null, 2),
      { mode: 0o600 },
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await c.end();
  }
}
main().catch(() => {
  console.error(
    "Isolated migration rehearsal failed at " +
      stage +
      "; no primary migration or subscriber transfer attempted. Sensitive details suppressed.",
  );
  process.exitCode = 1;
});
