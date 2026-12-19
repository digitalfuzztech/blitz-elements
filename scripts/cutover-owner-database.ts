import assert from "node:assert/strict";
import {
  createConnection,
  type Connection,
  type RowDataPacket,
} from "mysql2/promise";
import { createHash } from "node:crypto";
import { spawn, execFileSync } from "node:child_process";
import { createReadStream } from "node:fs";
import {
  mkdir,
  mkdtemp,
  readFile,
  writeFile,
  stat,
  realpath,
} from "node:fs/promises";
import { join, relative, isAbsolute } from "node:path";
import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import {
  migrationPlan,
  migrationStatus,
  applyMigrations,
} from "../src/backend/migrations.ts";
import { verifySchema } from "./verify-native-schema.ts";

const target = "blitz-new-dev-testing";
if (
  process.platform !== "win32" ||
  !process.argv.includes("--approved-local-cutover") ||
  !process.argv.includes("--database=" + target)
)
  throw Error("Exact approved Windows local owner target required.");
const native = configuration({
  APP_ENV: "development",
  APP_URL: "http://localhost:3001",
  DB_HOST: "127.0.0.1",
  DB_PORT: "3306",
  DB_NAME: target,
  DB_USERNAME: "root",
  DB_PASSWORD: "",
  BLITZ_FOUNDATION_LOCAL: "1",
  FOUNDATION_LOCAL_XAMPP: "1",
});
const db = database(native),
  owner = await db.connection();
type Snapshot = Record<
  string,
  { rows: number; digest: string; schema: string }
>;
async function snapshot(
  connection: Pick<Connection, "query">,
): Promise<Snapshot> {
  const [tables] = await connection.query<RowDataPacket[]>("SHOW FULL TABLES");
  const result: Snapshot = {};
  for (const table of tables) {
    assert.equal(
      Object.values(table)[1],
      "BASE TABLE",
      "Views require separate restoration review.",
    );
    const name = String(Object.values(table)[0]);
    assert.match(name, /^be_[a-z_]+$/);
    const [data] = await connection.query<RowDataPacket[]>(
      "SELECT * FROM `" + name + "`",
    );
    const [schema] = await connection.query<RowDataPacket[]>(
      "SHOW CREATE TABLE `" + name + "`",
    );
    const hashes = data
      .map((row) =>
        createHash("sha256").update(JSON.stringify(row)).digest("hex"),
      )
      .sort();
    result[name] = {
      rows: data.length,
      digest: createHash("sha256").update(hashes.join("\n")).digest("hex"),
      schema: String(schema[0]?.["Create Table"]),
    };
  }
  return result;
}
async function auxiliary(connection: Pick<Connection, "query">) {
  const [triggers] = await connection.query<RowDataPacket[]>("SHOW TRIGGERS");
  return triggers
    .map((row) => ({
      name: row["Trigger"],
      event: row["Event"],
      table: row["Table"],
      body: row["Statement"],
      timing: row["Timing"],
    }))
    .sort((a, b) => String(a.name).localeCompare(String(b.name)));
}
async function run(
  exe: string,
  args: string[],
  directory: string,
  input?: string,
) {
  const child = spawn(exe, args, {
    stdio: [input ? "pipe" : "ignore", "ignore", "pipe"],
  });
  const errors: Buffer[] = [];
  child.stderr!.on("data", (value) => errors.push(Buffer.from(value)));
  if (input) {
    child.stdin!.on("error", () => {});
    createReadStream(input).pipe(child.stdin!);
  }
  const code = await new Promise<number | null>((resolve, reject) => {
    child.once("error", reject);
    child.once("exit", resolve);
  });
  if (code !== 0) {
    await writeFile(
      join(directory, "private-database-error.log"),
      Buffer.concat(errors),
      { mode: 0o600 },
    );
    throw Error(
      "Database backup/restore executable failed; private diagnostics retained. No owner migrations applied.",
    );
  }
}
const privateBase = join(
  process.env["LOCALAPPDATA"]!,
  "BlitzElements",
  "backups",
);
let phase = "preflight";
try {
  const [identity] = await owner.query<RowDataPacket[]>(
    "SELECT DATABASE() AS db,VERSION() AS version,CURRENT_USER() AS account",
  );
  assert.equal(identity[0]?.["db"], target);
  assert.equal(identity[0]?.["version"], "10.4.32-MariaDB");
  assert.equal(identity[0]?.["account"], "root@localhost");
  const plan = await migrationPlan();
  assert.equal(
    plan.length,
    14,
    "Only the reviewed 14 migrations may be present.",
  );
  const before = await migrationStatus(owner);
  const apply = process.argv.includes("--apply");
  for (const [index, file] of plan.entries()) {
    const entry = before.find((row) => row["version"] === file.version);
    if (index < 12) {
      assert.ok(entry?.["completed_at"]);
      assert.equal(entry["checksum"], file.checksum);
      assert.equal(Number(entry["completed_steps"]), file.statements.length);
    } else
      assert.equal(
        entry,
        undefined,
        "013/014 must be pending; do not reapply an owner cutover.",
      );
  }
  assert.equal(before.length, 12);
  assert.deepEqual(
    plan.slice(12).map((file) => file.version),
    ["013_node_browser_sessions.sql", "014_native_session_authority.sql"],
  );
  assert.ok(
    plan
      .slice(12)
      .every(
        (file) =>
          file.statements.length === 1 &&
          /^CREATE TABLE be_(browser_sessions|auth_authority) \(/.test(
            file.statements[0]!,
          ),
      ),
  );
  if (!apply) {
    phase = "backup";
    await mkdir(privateBase, { recursive: true });
    const directory = await mkdtemp(
      join(
        privateBase,
        "owner-cutover-" + new Date().toISOString().replace(/[-:.]/g, "") + "-",
      ),
    );
    const account = process.env["USERDOMAIN"] + "\\" + process.env["USERNAME"];
    execFileSync(
      "icacls.exe",
      [
        directory,
        "/inheritance:r",
        "/grant:r",
        account + ":(OI)(CI)F",
        "*S-1-5-18:(OI)(CI)F",
      ],
      { stdio: "ignore" },
    );
    const snapshotBefore = await snapshot(owner);
    const triggersBefore = await auxiliary(owner);
    const [objects] = await owner.query<RowDataPacket[]>(
      "SELECT (SELECT COUNT(*) FROM information_schema.ROUTINES WHERE ROUTINE_SCHEMA=DATABASE()) AS routines,(SELECT COUNT(*) FROM information_schema.EVENTS WHERE EVENT_SCHEMA=DATABASE()) AS events",
    );
    assert.equal(
      Number(objects[0]?.["routines"]),
      0,
      "Routine restoration requires explicit object review.",
    );
    assert.equal(
      Number(objects[0]?.["events"]),
      0,
      "Do not restore enabled scheduled events automatically.",
    );
    const dump = join(directory, "blitz-new-dev-testing.sql");
    await run(
      "C:/xampp/mysql/bin/mysqldump.exe",
      [
        "--no-defaults",
        "--host=127.0.0.1",
        "--port=3306",
        "--user=root",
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
      ],
      directory,
    );
    assert.ok((await stat(dump)).size > 1000, "Backup must be nonempty.");
    const sql = await readFile(dump, "utf8");
    assert.ok(
      sql.includes("CREATE TABLE") &&
        sql.includes("INSERT INTO") &&
        sql.includes("Dump completed"),
    );
    assert.ok(
      !/^\s*(?:USE |CREATE DATABASE|DROP |TRUNCATE )/im.test(sql),
      "Restore dump may not select or replace an existing database.",
    );
    const restoreName =
      "blitz_owner_restore_" +
      new Date().toISOString().replace(/\D/g, "") +
      "_" +
      Math.random().toString(16).slice(2, 8);
    assert.match(restoreName, /^blitz_owner_restore_\d+_[a-f0-9]+$/);
    const operator = await createConnection(native.connection);
    try {
      await operator.query(
        "CREATE DATABASE `" +
          restoreName +
          "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
      );
    } finally {
      await operator.end();
    }
    phase = "restore-verification";
    await run(
      "C:/xampp/mysql/bin/mysql.exe",
      [
        "--no-defaults",
        "--host=127.0.0.1",
        "--port=3306",
        "--user=root",
        "--default-character-set=utf8mb4",
        restoreName,
      ],
      directory,
      dump,
    );
    const restored = await createConnection({
      ...native.connection,
      database: restoreName,
      bigNumberStrings: true,
      supportBigNumbers: true,
      dateStrings: true,
    });
    try {
      const [selected] = await restored.query<RowDataPacket[]>(
        "SELECT DATABASE() AS db",
      );
      assert.equal(selected[0]?.["db"], restoreName);
      assert.deepEqual(
        await snapshot(restored),
        snapshotBefore,
        "Restored schema/data must match every original table.",
      );
      assert.deepEqual(
        await auxiliary(restored),
        triggersBefore,
        "Restored trigger bodies must match.",
      );
    } finally {
      await restored.end();
    }
    assert.deepEqual(
      await snapshot(owner),
      snapshotBefore,
      "Original records changed during backup; stop before migration.",
    );
    const evidence = {
      target,
      restoreName,
      verifiedAt: new Date().toISOString(),
      backup: dump,
      backupSha256: createHash("sha256")
        .update(await readFile(dump))
        .digest("hex"),
      snapshot: snapshotBefore,
      triggers: triggersBefore,
    };
    await writeFile(
      join(directory, "verified-backup.json"),
      JSON.stringify(evidence, null, 2),
      { mode: 0o600 },
    );
    console.log(
      JSON.stringify(
        {
          backup: dump,
          evidence: join(directory, "verified-backup.json"),
          restoreDatabase: restoreName,
          verifiedTables: Object.keys(snapshotBefore).length,
          verifiedTriggers: triggersBefore.length,
          allDataAndSchemasMatch: true,
          ownerWrites: false,
        },
        null,
        2,
      ),
    );
  } else {
    phase = "approved-migrations";
    const file = process.argv
      .find((value) => value.startsWith("--verified-backup="))
      ?.slice(18);
    assert.ok(file, "Verified private backup evidence required.");
    const rel = relative(await realpath(privateBase), await realpath(file));
    assert.ok(!rel.startsWith("..") && !isAbsolute(rel));
    const evidence = JSON.parse(await readFile(file, "utf8")) as {
      target: string;
      backup: string;
      backupSha256: string;
      snapshot: Snapshot;
      triggers: Awaited<ReturnType<typeof auxiliary>>;
    };
    assert.equal(evidence.target, target);
    assert.equal(
      createHash("sha256")
        .update(await readFile(evidence.backup))
        .digest("hex"),
      evidence.backupSha256,
    );
    assert.deepEqual(
      await snapshot(owner),
      evidence.snapshot,
      "Original database changed since verified backup.",
    );
    assert.deepEqual(await auxiliary(owner), evidence.triggers);
    await applyMigrations(owner);
    const after = await migrationStatus(owner);
    assert.equal(after.length, 14);
    for (const file of plan) {
      const entry = after.find((row) => row["version"] === file.version);
      assert.equal(entry?.["checksum"], file.checksum);
      assert.ok(entry?.["completed_at"]);
      assert.equal(Number(entry?.["completed_steps"]), file.statements.length);
    }
    const current = await snapshot(owner);
    for (const [name, record] of Object.entries(evidence.snapshot))
      if (name !== "be_schema_migrations")
        assert.deepEqual(
          current[name],
          record,
          "Preservation mismatch in " + name,
        );
    for (const original of before)
      assert.deepEqual(
        after.find((row) => row["version"] === original["version"]),
        original,
      );
    assert.deepEqual(
      Object.keys(current)
        .filter((name) => !evidence.snapshot[name])
        .sort(),
      ["be_auth_authority", "be_browser_sessions"],
    );
    assert.equal(current["be_browser_sessions"]?.rows, 0);
    assert.equal(current["be_auth_authority"]?.rows, 0);
    assert.deepEqual(await auxiliary(owner), evidence.triggers);
    await verifySchema(
      owner,
      plan.flatMap((file) => file.statements),
    );
    await writeFile(
      join(file, "..", "cutover-result.json"),
      JSON.stringify(
        {
          target,
          migrations: 14,
          preservedExistingTables: Object.keys(evidence.snapshot).length - 1,
          allOriginalRecordsAndSchemasPreserved: true,
          completedAt: new Date().toISOString(),
        },
        null,
        2,
      ),
      { mode: 0o600 },
    );
    console.log(
      "PASS: owner 013/014 applied with native runner; 14 ledgers/schema verified; every pre-existing non-ledger table/schema/record and original ledger entry preserved exactly.",
    );
  }
} catch (error) {
  console.error(
    "Controlled local cutover stopped during " +
      phase +
      ". No automatic recovery attempted.",
  );
  throw error;
} finally {
  owner.release();
  await db.close();
}
