// Makes no changes to the primary database. Restore is allowed only into a new,
// explicitly named throwaway schema. No database is dropped by this command.
import assert from "node:assert/strict";
import { spawn, execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { createReadStream, readFileSync } from "node:fs";
import {
  mkdir,
  mkdtemp,
  writeFile,
  readFile,
  stat,
  unlink,
  realpath,
} from "node:fs/promises";
import { join, relative, isAbsolute } from "node:path";
import {
  createConnection,
  type Connection,
  type RowDataPacket,
} from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
import { migrationPlan } from "../src/backend/migrations.ts";

const target = "blitz-new-dev-testing";
let stage = "authorization",
  backupDirectory: string | undefined;
type Snapshot = {
  tables: Record<string, { count: number; dataDigest: string; schema: string }>;
  triggers: unknown[];
  routines: number;
  events: number;
};
async function identity(c: Connection, name: string) {
  const [rows] = await c.query<RowDataPacket[]>(
    "SELECT DATABASE() AS db,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
  );
  const row = rows[0]!;
  const normal = (v: unknown) =>
    String(v).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
  assert.ok(
    row["db"] === name &&
      row["version"] === "10.4.32-MariaDB" &&
      Number(row["port"]) === 3306 &&
      normal(row["base"]) === "c:/xampp/mysql" &&
      normal(row["data"]) === "c:/xampp/mysql/data",
    "Exact local XAMPP identity required.",
  );
}
async function snapshot(c: Connection): Promise<Snapshot> {
  await c.query("SET SESSION TRANSACTION READ ONLY");
  await c.query("START TRANSACTION READ ONLY");
  try {
    const [names] = await c.query<RowDataPacket[]>("SHOW FULL TABLES");
    const tables: Snapshot["tables"] = {};
    for (const item of names) {
      assert.equal(
        Object.values(item)[1],
        "BASE TABLE",
        "Views need a separate preservation review.",
      );
      const name = String(Object.values(item)[0]);
      assert.match(name, /^be_[a-z0-9_]+$/);
      const [rows] = await c.query<RowDataPacket[]>(
        "SELECT * FROM `" + name + "`",
      );
      const [ddl] = await c.query<RowDataPacket[]>(
        "SHOW CREATE TABLE `" + name + "`",
      );
      const hashes = rows
        .map((row) =>
          createHash("sha256").update(JSON.stringify(row)).digest("hex"),
        )
        .sort();
      tables[name] = {
        count: rows.length,
        dataDigest: createHash("sha256")
          .update(hashes.join("\n"))
          .digest("hex"),
        schema: String(ddl[0]?.["Create Table"]),
      };
    }
    const [triggers] = await c.query<RowDataPacket[]>("SHOW TRIGGERS");
    const [objects] = await c.query<RowDataPacket[]>(
      "SELECT (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE()) AS routines,(SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE()) AS events",
    );
    return {
      tables,
      triggers: triggers
        .map((row) => ({
          name: row["Trigger"],
          event: row["Event"],
          table: row["Table"],
          body: row["Statement"],
          timing: row["Timing"],
        }))
        .sort((a, b) => String(a.name).localeCompare(String(b.name))),
      routines: Number(objects[0]?.["routines"]),
      events: Number(objects[0]?.["events"]),
    };
  } finally {
    await c.rollback();
  }
}
async function command(exe: string, args: string[], input?: string) {
  const child = spawn(exe, args, {
    stdio: [input ? "pipe" : "ignore", "ignore", "pipe"],
    windowsHide: true,
  });
  let codeHint = "";
  child.stderr!.on("data", (chunk) => {
    const match = /ERROR\s+(\d+)\s+\(([A-Z0-9]+)\)/.exec(String(chunk));
    if (match) codeHint = match[1] + "/" + match[2];
  });
  if (input) {
    child.stdin!.on("error", () => {});
    createReadStream(input).pipe(child.stdin!);
  }
  const status = await new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", resolve);
  });
  if (status !== 0)
    throw Error(
      "Local backup/restore command failed " +
        codeHint +
        "; raw output suppressed.",
    );
}
async function main() {
  if (
    process.platform !== "win32" ||
    !process.argv.includes("--backup-and-restore-approved")
  )
    throw Error("Explicit local backup/restore authorization required.");
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const env = JSON.parse(
    readFileSync(join(root, "native/owner.json"), "utf8").replace(
      /^\uFEFF/,
      "",
    ),
  ) as Record<string, string>;
  const config = configuration(env);
  assert.ok(
    config.mode === "development" &&
      config.database === target &&
      config.connection.host === "127.0.0.1" &&
      config.connection.port === 3306 &&
      config.localDevelopment,
    "Primary local development profile required.",
  );
  const options = {
    ...config.connection,
    dateStrings: true,
    bigNumberStrings: true,
    supportBigNumbers: true,
    multipleStatements: false,
  };
  const owner = await createConnection(options);
  let restored: Connection | undefined, privateOptions: string | undefined;
  try {
    await identity(owner, target);
    stage = "private backup preparation";
    const base = join(root, "consolidation", "backups");
    await mkdir(base, { recursive: true });
    backupDirectory = await mkdtemp(
      join(
        base,
        "primary-" + new Date().toISOString().replace(/[-:.]/g, "") + "-",
      ),
    );
    const inside = relative(
      await realpath(process.cwd()),
      await realpath(backupDirectory),
    );
    assert.ok(inside.startsWith("..") || isAbsolute(inside));
    execFileSync(
      "icacls.exe",
      [
        backupDirectory,
        "/inheritance:r",
        "/grant:r",
        process.env["USERDOMAIN"] +
          "\\" +
          process.env["USERNAME"] +
          ":(OI)(CI)F",
        "*S-1-5-18:(OI)(CI)F",
      ],
      { stdio: "ignore", windowsHide: true },
    );
    const before = await snapshot(owner);
    assert.equal(
      before.routines,
      0,
      "Routine restoration requires separate review.",
    );
    assert.equal(
      before.events,
      0,
      "Scheduled events cannot be restored automatically.",
    );
    const quote = (value: unknown) =>
      '"' +
      String(value ?? "")
        .replaceAll("\\", "\\\\")
        .replaceAll('"', '\\"')
        .replaceAll("\r", "\\r")
        .replaceAll("\n", "\\n") +
      '"';
    privateOptions = join(backupDirectory, "temporary-client.cnf");
    await writeFile(
      privateOptions,
      "[client]\nhost=127.0.0.1\nport=3306\nuser=" +
        quote(config.connection.user) +
        "\npassword=" +
        quote(config.connection.password) +
        "\n",
      { mode: 0o600, flag: "wx" },
    );
    const dump = join(backupDirectory, "primary.sql");
    stage = "consistent primary backup";
    await command("C:/xampp/mysql/bin/mysqldump.exe", [
      "--defaults-file=" + privateOptions,
      "--single-transaction",
      "--routines",
      "--events",
      "--triggers",
      "--hex-blob",
      "--skip-add-drop-table",
      "--skip-lock-tables",
      "--default-character-set=utf8mb4",
      "--result-file=" + dump,
      target,
    ]);
    const contents = await readFile(dump, "utf8"),
      size = (await stat(dump)).size;
    assert.ok(
      size > 1000 &&
        contents.includes("CREATE TABLE") &&
        contents.includes("INSERT INTO") &&
        contents.includes("Dump completed"),
      "Nonempty structurally complete backup required.",
    );
    assert.ok(
      !/^\s*(?:\/\*!\d+\s*)?(?:USE\s|CREATE\s+DATABASE|DROP\s+(?:DATABASE|TABLE)|TRUNCATE\s)/im.test(
        contents,
      ),
      "Restore must not select or replace an existing database.",
    );
    const name =
      "blitz_consolidation_restore_" +
      new Date().toISOString().replace(/\D/g, "").slice(0, 14) +
      "_" +
      randomBytes(4).toString("hex");
    assert.match(name, /^blitz_consolidation_restore_\d{14}_[a-f0-9]{8}$/);
    stage = "isolated restore target creation";
    const { database: _selectedDatabase, ...serverOptions } = options;
    const operator = await createConnection(serverOptions);
    try {
      const [instance] = await operator.query<RowDataPacket[]>(
        "SELECT @@basedir AS base,@@datadir AS data,@@port AS port,VERSION() AS version",
      );
      const norm = (v: unknown) =>
        String(v).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
      assert.ok(
        instance[0]?.["version"] === "10.4.32-MariaDB" &&
          norm(instance[0]["base"]) === "c:/xampp/mysql" &&
          norm(instance[0]["data"]) === "c:/xampp/mysql/data" &&
          Number(instance[0]["port"]) === 3306,
      );
      const [existing] = await operator.execute<RowDataPacket[]>(
        "SELECT SCHEMA_NAME FROM information_schema.SCHEMATA WHERE SCHEMA_NAME=?",
        [name],
      );
      assert.equal(existing.length, 0);
      await operator.query(
        "CREATE DATABASE `" +
          name +
          "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
      );
    } finally {
      await operator.end();
    }
    stage = "restore into new isolated schema";
    await command(
      "C:/xampp/mysql/bin/mysql.exe",
      [
        "--defaults-file=" + privateOptions,
        "--default-character-set=utf8mb4",
        name,
      ],
      dump,
    );
    restored = await createConnection({ ...options, database: name });
    await identity(restored, name);
    const afterRestore = await snapshot(restored);
    assert.deepEqual(
      afterRestore,
      before,
      "Every restored table/data/trigger must match the original snapshot.",
    );
    const freshOwner = await createConnection(options);
    let after: Snapshot;
    try {
      await identity(freshOwner, target);
      after = await snapshot(freshOwner);
    } finally {
      await freshOwner.end();
    }
    assert.deepEqual(
      after,
      before,
      "Primary data changed during backup; quiesce application before approving cutover.",
    );
    const [ledger] = await restored.query<RowDataPacket[]>(
      "SELECT version,checksum,completed_at FROM be_schema_migrations ORDER BY version",
    );
    const migrations = await migrationPlan();
    assert.ok(
      ledger.every(
        (row) =>
          row["completed_at"] &&
          migrations.some(
            (file) =>
              file.version === row["version"] &&
              file.checksum === row["checksum"],
          ),
      ),
    );
    const [critical] = await restored.query<RowDataPacket[]>(
      "SELECT COUNT(DISTINCT u.id) AS administrators,SUM(m.verified_at IS NOT NULL) AS verified_mfa FROM be_users u JOIN be_platform_roles r ON r.user_id=u.id LEFT JOIN be_mfa m ON m.user_id=u.id WHERE u.email IN ('admin@blitzelement.com','products@blitzelement.com')",
    );
    const manifest = {
      primary: target,
      noPrimaryWrites: true,
      backup: dump,
      bytes: size,
      sha256: createHash("sha256").update(contents).digest("hex"),
      restoreDatabase: name,
      restorationVerified: true,
      primaryUnchanged: true,
      restoredTables: Object.keys(before.tables).length,
      restoredRows: Object.values(before.tables).reduce(
        (sum, item) => sum + item.count,
        0,
      ),
      restoredTriggers: before.triggers.length,
      restoredMigrations: ledger.length,
      criticalAccounts: critical[0],
      createdUtc: new Date().toISOString(),
      note: "Private backup; no database deleted, no primary migration or subscriber transfer executed.",
    };
    await writeFile(
      join(backupDirectory, "verification.json"),
      JSON.stringify(manifest, null, 2),
      { mode: 0o600 },
    );
    console.log(JSON.stringify(manifest, null, 2));
  } finally {
    if (privateOptions) await unlink(privateOptions).catch(() => {});
    if (restored) await restored.end();
    await owner.end();
  }
}
main().catch(() => {
  console.error(
    "Backup/restoration stopped at " +
      stage +
      "; raw account data suppressed. No primary migration or restoration was performed. Private backup directory: " +
      (backupDirectory ?? "not created"),
  );
  process.exitCode = 1;
});
