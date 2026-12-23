import assert from "node:assert/strict";
import { readFileSync, writeFileSync, mkdirSync, existsSync } from "node:fs";
import { join } from "node:path";
import { randomBytes } from "node:crypto";
import {
  createConnection,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
import { applyMigrations } from "../src/backend/migrations.ts";
import { publishPlan } from "../src/backend/products.ts";
async function main() {
  assert.ok(
    process.platform === "win32" &&
      process.argv.includes("--isolated-regression-approved"),
  );
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const owner = JSON.parse(
    readFileSync(join(root, "native/owner.json"), "utf8"),
  );
  const cfg = configuration(owner);
  assert.ok(cfg.localXampp);
  const phase34 = process.argv.includes("--phase34");
  const phase35 = process.argv.includes("--phase35");
  const target = phase35
    ? "blitz_phase3_final_regression_test"
    : phase34
      ? "blitz_phase34_test"
      : "blitz_phase3_regression_test";
  const dir = join(
    root,
    phase35 ? "phase3-final" : phase34 ? "phase34" : "phase3-regression",
  );
  mkdirSync(dir, { recursive: true });
  const file = join(dir, "test.json");
  if (!existsSync(file)) {
    const source = JSON.parse(
      readFileSync(join(root, "phase3/test.json"), "utf8"),
    );
    const profile = {
      ...source,
      DB_NAME: target,
      APP_URL: "http://localhost:3197",
      BLITZ_TEST_CONFIG_FILE: file,
      MFA_ENCRYPTION_KEY: randomBytes(32).toString("base64"),
      MAIL_TRANSPORT: "spool",
      MAIL_SPOOL_PATH: join(dir, "mail"),
      BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "0",
      BLITZ_PHASE31_SMTP_RECIPIENTS: "",
    };
    mkdirSync(profile.MAIL_SPOOL_PATH, { recursive: true });
    writeFileSync(file, JSON.stringify(profile, null, 2), { mode: 0o600 });
  }
  const { database: _db, ...server } = cfg.connection;
  const c = await createConnection(server);
  try {
    const [identity] = await c.query<RowDataPacket[]>(
      "SELECT @@basedir AS base,VERSION() AS version",
    );
    assert.ok(
      String(identity[0]?.["base"])
        .replaceAll("\\", "/")
        .toLowerCase()
        .startsWith("c:/xampp/mysql") &&
        identity[0]?.["version"] === "10.4.32-MariaDB",
    );
    await c.query(
      `CREATE DATABASE IF NOT EXISTS \`${target}\` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci`,
    );
    await c.changeUser({ database: target });
    const [actual] = await c.query<RowDataPacket[]>("SELECT DATABASE() AS db");
    assert.equal(actual[0]?.["db"], target);
    await applyMigrations(
      c as unknown as Parameters<typeof applyMigrations>[0],
    );
    for (const product of ["task-manager", "whatsapp-ai-chatbot"]) {
      const [found] = await c.execute<RowDataPacket[]>(
        "SELECT p.id FROM be_plans p JOIN be_mock_plan_policy m ON m.plan_id=p.id WHERE p.product_code=?",
        [product],
      );
      if (found.length) continue;
      const [p] = await c.execute<ResultSetHeader>(
        "INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES (?,'Isolated regression fixture',10000,'NPR',30,1)",
        [product],
      );
      await publishPlan(
        c as unknown as Parameters<typeof publishPlan>[0],
        String(p.insertId),
        {
          availability: "draft",
          intervalUnit: "month",
          intervalCount: 1,
          features: [
            product === "task-manager"
              ? "task_manager.access"
              : "whatsapp.access",
          ],
          limits: { team_members: { state: "limited", value: 5 } },
        },
      );
      await c.execute(
        "UPDATE be_plan_settings SET availability='available' WHERE plan_id=?",
        [p.insertId],
      );
      await c.execute(
        "INSERT INTO be_mock_plan_policy(plan_id,label,enabled) VALUES (?,?,1)",
        [p.insertId, "Isolated regression · " + product],
      );
    }
    console.log(
      `Isolated regression database ready: ${target}; capture only; no owner/source mutations.`,
    );
  } finally {
    await c.end();
  }
}
main().catch((error: unknown) => {
  if (error instanceof Error && !("sql" in error) && !("sqlMessage" in error))
    console.error(error.message);
  if (error && typeof error === "object" && "code" in error)
    console.error("Setup error code: " + String(error.code));
  console.error(
    "Isolated regression setup failed; sensitive details suppressed.",
  );
  process.exitCode = 1;
});
