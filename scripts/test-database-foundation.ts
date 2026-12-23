import { createConnection, type RowDataPacket } from "mysql2/promise";
import assert from "node:assert/strict";
import { execFileSync } from "node:child_process";
import {
  applyMigrations,
  migrationStatus,
  migrationPlan,
} from "../src/backend/migrations.ts";
import { database } from "../src/backend/database.ts";
import { testConfiguration } from "./migration-test-config.ts";
import { verifySchema } from "./verify-native-schema.ts";
const config = testConfiguration();
const { database: _target, ...operatorOptions } = config.connection;
const operator = await createConnection(operatorOptions);
try {
  const [rows] = await operator.query<RowDataPacket[]>(
    "SELECT CURRENT_USER() AS account,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
  );
  const r = rows[0];
  const normal = (v: unknown) =>
    String(v).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
  assert.ok(
    r &&
      r["account"] === "root@localhost" &&
      r["version"] === "10.4.32-MariaDB" &&
      Number(r["port"]) === 3306 &&
      normal(r["base"]) === "c:/xampp/mysql" &&
      normal(r["data"]) === "c:/xampp/mysql/data",
  );
  assert.ok(
    [
      "blitz_phase3_test",
      "blitz_typescript_migration_test",
      "blitz_typescript_final_complete_test",
    ].includes(config.database),
  );
  await operator.query(
    "CREATE DATABASE IF NOT EXISTS `" +
      config.database +
      "` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
  );
} finally {
  await operator.end();
}
const db = database(config);
try {
  const c = await db.connection();
  assert.throws(
    () => c.query("SELECT * FROM `blitz-new-dev-testing`.`be_users`"),
    /boundary/,
  );
  assert.throws(
    () => c.query("USE blitz_typescript_migration_test"),
    /boundary/,
  );
  try {
    await applyMigrations(c);
    const ledger = await migrationStatus(c);
    const plan = await migrationPlan();
    assert.equal(ledger.length, plan.length);
    const php = JSON.parse(
      execFileSync(
        "php",
        [
          "-r",
          '$r=[];foreach(glob("backend/migrations/*.sql") as $p)$r[basename($p)]=hash_file("sha256",$p);echo json_encode($r);',
        ],
        { encoding: "utf8" },
      ),
    ) as Record<string, string>;
    for (const f of plan) {
      assert.equal(f.checksum, php[f.version]);
      assert.equal(
        ledger.find((r) => r["version"] === f.version)?.["checksum"],
        f.checksum,
      );
    }
    await applyMigrations(c);
    assert.equal((await migrationStatus(c)).length, plan.length);
    await verifySchema(
      c,
      plan.flatMap((migration) => migration.statements),
    );
    const [tables] = await c.query<RowDataPacket[]>("SHOW TABLES");
    const [triggers] = await c.query<RowDataPacket[]>("SHOW TRIGGERS");
    for (const f of plan)
      for (const s of f.statements) {
        const table = /^CREATE TABLE (\w+)/.exec(s)?.[1];
        const trigger = /^CREATE TRIGGER (\w+)/.exec(s)?.[1];
        if (
          table &&
          !plan.some((f) => f.statements.includes("DROP TABLE " + table))
        )
          assert.ok(
            tables.some((r) => Object.values(r)[0] === table),
            table,
          );
        if (trigger)
          assert.ok(
            triggers.some((r) => r["Trigger"] === trigger),
            trigger,
          );
      }
    await c.beginTransaction();
    try {
      await c.query(
        "UPDATE be_schema_migrations SET checksum=REPEAT('0',64) WHERE version='001_platform.sql'",
      );
      await assert.rejects(applyMigrations(c), /checksum/);
    } finally {
      await c.rollback();
    }
    await c.beginTransaction();
    try {
      await c.query(
        "UPDATE be_schema_migrations SET completed_at=NULL,completed_steps=0 WHERE version='001_platform.sql'",
      );
      await assert.rejects(applyMigrations(c), /Incomplete/);
    } finally {
      await c.rollback();
    }
    const other = await db.connection();
    try {
      await c.query("SELECT GET_LOCK('blitz_schema_migrations',1)");
      await assert.rejects(applyMigrations(other), /lock unavailable/);
    } finally {
      await c.query("SELECT RELEASE_LOCK('blitz_schema_migrations')");
      other.release();
    }
    console.log(
      `PASS: ${plan.length} migrations with PHP-compatible checksums, tables/triggers, rerun, checksum/partial rejection, competing lock and cross-schema SQL denial.`,
    );
  } finally {
    c.release();
  }
  await assert.rejects(
    db.transaction(async (c) => {
      await c.query(
        "INSERT INTO be_users(email,name,password_hash) VALUES ('rollback-ts@example.invalid','Fixture','fixture')",
      );
      throw new Error("rollback");
    }),
    /rollback/,
  );
  const check = await db.connection();
  try {
    const [r] = await check.query<RowDataPacket[]>(
      "SELECT COUNT(*) AS n FROM be_users WHERE email='rollback-ts@example.invalid'",
    );
    assert.equal(Number(r[0]?.["n"]), 0);
  } finally {
    check.release();
  }
  await Promise.all(
    Array.from({ length: 8 }, () =>
      db.transaction(async (c) => {
        await c.query(
          "INSERT INTO be_rate_limits(bucket,attempts,window_start) VALUES ('ts-concurrency',1,0) ON DUPLICATE KEY UPDATE attempts=attempts+1",
        );
      }),
    ),
  );
  console.log("PASS: transaction rollback and eight concurrent operations.");
} finally {
  await db.close();
}
