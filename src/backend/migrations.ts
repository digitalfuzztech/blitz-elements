import { createHash } from "node:crypto";
import { readdir, readFile } from "node:fs/promises";
import { existsSync } from "node:fs";
import type { PoolConnection, RowDataPacket } from "mysql2/promise";

export async function migrationPlan() {
  const packaged = new URL("./migrations/", import.meta.url);
  const directory = existsSync(packaged)
    ? packaged
    : new URL("../../backend/migrations/", import.meta.url);
  const files = (await readdir(directory))
    .filter((name) => /^\d+_[a-z_]+\.sql$/.test(name))
    .sort();
  return Promise.all(
    files.map(async (version) => {
      const bytes = await readFile(new URL(version, directory));
      return {
        version,
        checksum: createHash("sha256").update(bytes).digest("hex"),
        statements: bytes
          .toString("utf8")
          .split(";")
          .map((s) => s.trim())
          .filter(Boolean),
      };
    }),
  );
}
export function safeStatement(statement: string) {
  let inspection = statement;
  if (
    /^CREATE TRIGGER be_trust_[a-z_]+ AFTER DELETE ON be_(?:platform_roles|platform_permission_overrides) FOR EACH ROW UPDATE be_trusted_devices /.test(
      statement,
    )
  )
    inspection = inspection.replace(" AFTER DELETE ON ", " AFTER EVENT ON ");
  return !/\b(DROP|TRUNCATE|DELETE|ALTER)\b/i.test(inspection);
}
export async function migrationStatus(client: PoolConnection) {
  const [tables] = await client.query<RowDataPacket[]>(
    "SELECT TABLE_NAME FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() AND TABLE_NAME='be_schema_migrations'",
  );
  if (!tables.length) return [];
  const [columns] = await client.query<RowDataPacket[]>(
    "SHOW COLUMNS FROM be_schema_migrations",
  );
  if (
    columns.map((c) => c["Field"]).join(",") !==
    "version,checksum,completed_steps,completed_at"
  )
    throw new Error("Unknown migration ledger. Reconciliation required.");
  const [rows] = await client.query<RowDataPacket[]>(
    "SELECT * FROM be_schema_migrations ORDER BY version",
  );
  return rows;
}
export async function applyMigrations(client: PoolConnection) {
  const [lock] = await client.query<RowDataPacket[]>(
    "SELECT GET_LOCK('blitz_schema_migrations',5) AS acquired",
  );
  if (Number(lock[0]?.["acquired"]) !== 1)
    throw new Error("Migration lock unavailable.");
  try {
    const plan = await migrationPlan();
    const ledger = await migrationStatus(client);
    if (
      ledger.some(
        (row) => !plan.some((file) => file.version === row["version"]),
      )
    )
      throw new Error("Unknown migration history.");
    // Preflight the entire ledger before any DDL or ledger writes.
    for (const file of plan) {
      const existing = ledger.find((row) => row["version"] === file.version);
      if (existing && existing["checksum"] !== file.checksum)
        throw new Error("Applied migration checksum changed.");
      // Even zero completed steps may mean DDL succeeded before its ledger update.
      if (existing && !existing["completed_at"])
        throw new Error(
          "Incomplete migration. Manual forward reconciliation required.",
        );
      if (!file.statements.every(safeStatement))
        throw new Error(
          "Migration requires separate destructive-statement review.",
        );
    }
    const [objects] = await client.query<RowDataPacket[]>(
      "SELECT TABLE_NAME AS name FROM information_schema.TABLES WHERE TABLE_SCHEMA=DATABASE() UNION SELECT TRIGGER_NAME AS name FROM information_schema.TRIGGERS WHERE TRIGGER_SCHEMA=DATABASE()",
    );
    for (const file of plan.filter(
      (f) => !ledger.some((r) => r["version"] === f.version),
    )) {
      for (const statement of file.statements) {
        const name = /^CREATE (?:TABLE|TRIGGER)\s+(be_[a-z_]+)/i.exec(
          statement,
        )?.[1];
        if (name && objects.some((row) => row["name"] === name))
          throw new Error(
            "Schema object collision. Manual reconciliation required.",
          );
      }
    }
    await client.query(
      "CREATE TABLE IF NOT EXISTS be_schema_migrations (version VARCHAR(100) PRIMARY KEY, checksum CHAR(64) NOT NULL, completed_steps INT NOT NULL DEFAULT 0, completed_at DATETIME NULL) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4",
    );
    for (const file of plan) {
      if (ledger.some((row) => row["version"] === file.version)) continue;
      await client.execute(
        "INSERT INTO be_schema_migrations (version,checksum) VALUES (?,?)",
        [file.version, file.checksum],
      );
      for (const [index, statement] of file.statements.entries()) {
        await client.query(statement);
        await client.execute(
          "UPDATE be_schema_migrations SET completed_steps=? WHERE version=?",
          [index + 1, file.version],
        );
      }
      await client.execute(
        "UPDATE be_schema_migrations SET completed_at=UTC_TIMESTAMP() WHERE version=?",
        [file.version],
      );
    }
  } finally {
    await client.query("SELECT RELEASE_LOCK('blitz_schema_migrations')");
  }
}
