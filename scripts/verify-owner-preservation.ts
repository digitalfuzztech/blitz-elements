import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { createConnection, type RowDataPacket } from "mysql2/promise";
import { loadNativeEnvironment } from "./native-environment.mjs";
import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { migrationPlan, migrationStatus } from "../src/backend/migrations.ts";
import { open } from "../src/backend/crypto.ts";
if (!process.argv.includes("--approved-local-read-only"))
  throw Error("Explicit owner read-only verification required.");
loadNativeEnvironment();
const config = configuration();
assert.ok(
  config.localDevelopment && config.database === "blitz-new-dev-testing",
);
const evidencePath = process.argv
  .find((value) => value.startsWith("--evidence="))
  ?.slice(11);
assert.ok(evidencePath);
const evidence = JSON.parse(await readFile(evidencePath, "utf8")) as {
  target: string;
  restoreName: string;
  snapshot: Record<string, unknown>;
};
assert.equal(evidence.target, config.database);
assert.match(evidence.restoreName, /^blitz_owner_restore_\d+_[a-f0-9]+$/);
const db = database(config),
  owner = await db.connection();
const restored = await createConnection({
  ...config.connection,
  database: evidence.restoreName,
  supportBigNumbers: true,
  bigNumberStrings: true,
  dateStrings: true,
});
const hash = (row: RowDataPacket) =>
  createHash("sha256").update(JSON.stringify(row)).digest("hex");
try {
  await owner.query("SET TRANSACTION READ ONLY");
  await owner.beginTransaction();
  await restored.query("SET TRANSACTION READ ONLY");
  await restored.beginTransaction();
  const [identity] = await restored.query<RowDataPacket[]>(
    "SELECT DATABASE() AS db",
  );
  assert.equal(identity[0]?.["db"], evidence.restoreName);
  let tables = 0,
    originalRows = 0;
  for (const name of Object.keys(evidence.snapshot)) {
    assert.match(name, /^be_[a-z_]+$/);
    const [before] = await restored.query<RowDataPacket[]>(
      "SELECT * FROM `" + name + "`",
    );
    const [after] = await owner.query<RowDataPacket[]>(
      "SELECT * FROM `" + name + "`",
    );
    const hashes = new Set(after.map(hash));
    assert.ok(
      before.every((row) => hashes.has(hash(row))),
      "Original record changed in " + name,
    );
    if (!["be_schema_migrations", "be_rate_limits"].includes(name))
      assert.equal(
        after.length,
        before.length,
        "Unexpected persistent data change in " + name,
      );
    if (name !== "be_schema_migrations") {
      const [oldSchema] = await restored.query<RowDataPacket[]>(
        "SHOW CREATE TABLE `" + name + "`",
      );
      const [newSchema] = await owner.query<RowDataPacket[]>(
        "SHOW CREATE TABLE `" + name + "`",
      );
      assert.equal(
        newSchema[0]?.["Create Table"],
        oldSchema[0]?.["Create Table"],
        "Original schema changed in " + name,
      );
    }
    tables++;
    originalRows += before.length;
  }
  const ledger = await migrationStatus(owner),
    plan = await migrationPlan();
  assert.equal(ledger.length, 14);
  for (const file of plan)
    assert.equal(
      ledger.find((row) => row["version"] === file.version)?.["checksum"],
      file.checksum,
    );
  const [mfa] = await owner.query<RowDataPacket[]>(
    "SELECT secret_cipher FROM be_mfa",
  );
  for (const row of mfa)
    assert.match(
      await open(
        String(row["secret_cipher"]),
        process.env["MFA_ENCRYPTION_KEY"] ?? "",
      ),
      /^[A-Z2-7]+=*$/i,
    );
  console.log(
    JSON.stringify(
      {
        database: config.database,
        readOnly: true,
        originalTablesVerified: tables,
        originalRecordsPreserved: originalRows,
        migrations: 14,
        mfaRecordsDecryptable: mfa.length,
        actualOwnerPasswordLogin: "manual verification required",
        permittedRuntimeChanges:
          "new anonymous browser state/rate counter only",
      },
      null,
      2,
    ),
  );
} finally {
  await owner.rollback();
  await restored.rollback();
  owner.release();
  await restored.end();
  await db.close();
}
