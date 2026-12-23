import { existsSync, mkdirSync, writeFileSync, readFileSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import {
  createConnection,
  type RowDataPacket,
  type ResultSetHeader,
} from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import {
  applyMigrations,
  migrationStatus,
  migrationPlan,
} from "../src/backend/migrations.ts";
import { publishPlan } from "../src/backend/products.ts";
import { provisionAdministrator } from "../src/backend/provisioning.ts";

const command = process.argv[2] ?? "status";
if (process.platform !== "win32" || !process.env["LOCALAPPDATA"])
  throw Error("This isolated XAMPP operator is local Windows only.");
const directory = join(process.env["LOCALAPPDATA"], "BlitzElements", "phase3");
mkdirSync(directory, { recursive: true });
const configPath = join(directory, "test.json"),
  manualPath = join(directory, "development.json"),
  spool = join(directory, "mail");
function readPrivateProfile(file: string): Record<string, string> {
  try {
    const result: unknown = JSON.parse(readFileSync(file, "utf8"));
    if (!result || typeof result !== "object" || Array.isArray(result))
      throw Error();
    return result as Record<string, string>;
  } catch {
    throw Error("Invalid private Phase 3 profile; review it locally.");
  }
}
if (command === "prepare-smtp") {
  const source = readPrivateProfile(manualPath);
  const target = join(directory, "smtp-manual.json");
  if (source["DB_NAME"] !== "blitz_phase3_test" || source["APP_ENV"] !== "test")
    throw Error("Isolated Phase 3 profile required.");
  if (!existsSync(target))
    writeFileSync(
      target,
      JSON.stringify(
        {
          ...source,
          BLITZ_TEST_CONFIG_FILE: target,
          MAIL_TRANSPORT: "smtp",
          MAIL_HOST: "smtp.hostinger.com",
          MAIL_PORT: "465",
          MAIL_ENCRYPTION: "ssl",
          MAIL_USERNAME: "products@blitzelement.com",
          MAIL_PASSWORD: "",
          MAIL_FROM: "registration@blitzelement.com",
          MAIL_FROM_NAME: "Blitz Elements Registration",
          APP_PUBLIC_URL: "https://blitzelement.com",
          MAIL_REPLY_TO: "products@blitzelement.com",
          MAIL_SENDER_CONFIRMED: "1",
          BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "0",
          BLITZ_PHASE31_SMTP_RECIPIENTS: "",
        },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
  console.log(
    "Private live SMTP profile (disabled until explicitly authorized): " +
      target,
  );
  const prepared = readPrivateProfile(target);
  if (
    !prepared["MAIL_PASSWORD"] &&
    prepared["BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED"] === "0"
  ) {
    const passwords = new Set<string>();
    for (const file of [
      join(process.cwd(), ".env"),
      join(process.env["LOCALAPPDATA"], "BlitzElements/native/owner.json"),
    ]) {
      if (!existsSync(file)) continue;
      try {
        const text = readFileSync(file, "utf8");
        const values = file.endsWith(".json")
          ? JSON.parse(text)
          : parseEnv(text);
        if (
          values.MAIL_HOST === "smtp.hostinger.com" &&
          values.MAIL_USERNAME === "products@blitzelement.com" &&
          typeof values.MAIL_PASSWORD === "string" &&
          values.MAIL_PASSWORD
        )
          passwords.add(values.MAIL_PASSWORD);
      } catch {
        /* Never print private configuration parse details. */
      }
    }
    if (passwords.size === 1) {
      prepared["MAIL_PASSWORD"] = [...passwords][0]!;
      prepared["APP_PUBLIC_URL"] = "https://blitzelement.com";
      writeFileSync(target, JSON.stringify(prepared, null, 2), { mode: 0o600 });
      console.log(
        "Existing matching MAIL_PASSWORD copied privately. Live delivery remains disabled and requires approved recipients; SMTP validity is unverified.",
      );
    } else
      console.log(
        "Enter the mailbox MAIL_PASSWORD in the private profile. No matching unambiguous credential was copied.",
      );
  }
  process.exit(0);
}
if (command === "mail") {
  process.env["BLITZ_TEST_CONFIG_FILE"] ??= manualPath;
  process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] = "1";
  process.argv.push("--once");
  await import("./phase3-mail-worker.ts");
  console.log(
    "Bounded mail processing completed. Inspect delivery state; SMTP acceptance does not confirm inbox receipt.",
  );
  process.exit(0);
}
if (command === "init") {
  mkdirSync(spool, { recursive: true });
  const template = {
    APP_ENV: "test",
    APP_URL: "http://localhost:3197",
    APP_TIMEZONE: "Asia/Kathmandu",
    DB_HOST: "127.0.0.1",
    DB_PORT: "3306",
    DB_NAME: "blitz_phase3_test",
    DB_USERNAME: "root",
    DB_PASSWORD: "",
    MFA_ENCRYPTION_KEY: Buffer.alloc(32, 7).toString("base64"),
    MAIL_TRANSPORT: "spool",
    MAIL_SPOOL_PATH: spool,
    MAIL_REPLY_TO: "products@blitzelement.com",
    APP_PUBLIC_URL: "http://localhost:3001",
    BLITZ_PHASE3_TEST_AUTHORIZED: "1",
    BLITZ_PHASE3_MOCK_ENABLED: "1",
  };
  if (!existsSync(configPath))
    writeFileSync(configPath, JSON.stringify(template, null, 2), {
      flag: "wx",
      mode: 0o600,
    });
  if (!existsSync(manualPath))
    writeFileSync(
      manualPath,
      JSON.stringify(
        {
          ...template,
          APP_URL: "http://localhost:3001",
          BLITZ_TEST_CONFIG_FILE: manualPath,
        },
        null,
        2,
      ),
      { flag: "wx", mode: 0o600 },
    );
  const manual = JSON.parse(readFileSync(manualPath, "utf8")) as Record<
    string,
    string
  >;
  if (
    manual["DB_NAME"] === "blitz_phase3_test" &&
    manual["BLITZ_TEST_CONFIG_FILE"] === undefined
  )
    writeFileSync(
      manualPath,
      JSON.stringify(
        { ...manual, BLITZ_TEST_CONFIG_FILE: manualPath },
        null,
        2,
      ),
      { mode: 0o600 },
    );
}
process.env["BLITZ_TEST_CONFIG_FILE"] ??= ["mail", "invite-products"].includes(
  command,
)
  ? manualPath
  : configPath;
process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] = "1";
const config = testConfiguration();
if (config.database !== "blitz_phase3_test")
  throw Error("Exact Phase 3 isolated database required.");
process.env["APP_ENV"] = "test";
process.env["MFA_ENCRYPTION_KEY"] = (
  JSON.parse(
    readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"], "utf8"),
  ) as Record<string, string>
)["MFA_ENCRYPTION_KEY"];
process.env["MAIL_TRANSPORT"] = "spool";
process.env["MAIL_SPOOL_PATH"] = spool;
process.env["APP_PUBLIC_URL"] = config.origin;
if (command === "init") {
  const { database: _database, ...connection } = config.connection;
  const operator = await createConnection(connection);
  try {
    const [rows] = await operator.query<RowDataPacket[]>(
      "SELECT DATABASE() AS db,CURRENT_USER() AS account,VERSION() AS version,@@basedir AS base,@@datadir AS data,@@port AS port",
    );
    const r = rows[0]!;
    const normal = (v: unknown) =>
      String(v).replaceAll("\\", "/").replace(/\/$/, "").toLowerCase();
    if (
      r["db"] !== null ||
      r["account"] !== "root@localhost" ||
      r["version"] !== "10.4.32-MariaDB" ||
      Number(r["port"]) !== 3306 ||
      normal(r["base"]) !== "c:/xampp/mysql" ||
      normal(r["data"]) !== "c:/xampp/mysql/data"
    )
      throw Error("Local XAMPP identity mismatch.");
    if (process.argv.includes("--reset-isolated-fixtures")) {
      await operator.changeUser({ database: "blitz_phase3_test" });
      const [selected] = await operator.query<RowDataPacket[]>(
        "SELECT DATABASE() AS db",
      );
      if (selected[0]?.["db"] !== "blitz_phase3_test")
        throw Error("Isolated reset target mismatch.");
      await operator.query("DROP DATABASE `blitz_phase3_test`");
      console.log(
        "Explicit isolated fixture reset: blitz_phase3_test only; no owner database touched.",
      );
    }
    await operator.query(
      "CREATE DATABASE IF NOT EXISTS `blitz_phase3_test` CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci",
    );
  } finally {
    await operator.end();
  }
}
const db = database(config),
  c = await db.connection();
try {
  if (command === "init") {
    await applyMigrations(c);
    for (const product of ["task-manager", "whatsapp-ai-chatbot"]) {
      const label = "Development fixture · " + product;
      const [existing] = await c.execute<RowDataPacket[]>(
        "SELECT plan_id FROM be_mock_plan_policy WHERE label=?",
        [label],
      );
      if (existing.length) continue;
      const [inserted] = await c.execute<ResultSetHeader>(
        "INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES (?,'Development test plan',10000,'NPR',30,1)",
        [product],
      );
      const plan = String(inserted.insertId);
      await publishPlan(c, plan, {
        availability: "draft",
        intervalUnit: "month",
        intervalCount: 1,
        features: [
          product === "task-manager"
            ? "task_manager.access"
            : "whatsapp.access",
        ],
        limits: { team_members: { state: "limited", value: 5 } },
      });
      await c.execute(
        "UPDATE be_plan_settings SET availability='available' WHERE plan_id=?",
        [plan],
      );
      await c.execute(
        "INSERT INTO be_mock_plan_policy(plan_id,label,enabled) VALUES (?,?,1)",
        [plan, label],
      );
    }
    console.log(
      "PASS: exact isolated XAMPP database initialized; additive migrations and clearly labelled NPR 100 development fixtures only.",
    );
    console.log(
      "Private fixture configuration: " +
        configPath +
        "\nPrivate manual configuration: " +
        manualPath +
        "\nPrivate mail capture: " +
        spool,
    );
  } else if (command === "invite-products") {
    const email = process.argv[3];
    if (!email)
      throw Error(
        "Supply an isolated administrator email; invitation goes to local capture only.",
      );
    await provisionAdministrator(
      c,
      {
        contactEmail: email,
        name: "Isolated Products Administrator",
        role: "products_admin",
      },
      config.origin,
    );
    console.log(
      "Isolated administrator invitation queued. Process private mail capture and activate; no password was seeded.",
    );
  } else if (command === "status") {
    const ledger = await migrationStatus(c),
      plan = await migrationPlan();
    console.log(
      JSON.stringify({
        database: config.database,
        applied: ledger.length,
        pending: plan
          .filter((p) => !ledger.some((r) => r["version"] === p.version))
          .map((p) => p.version),
      }),
    );
  } else throw Error("Use init, status, mail or invite-products EMAIL.");
} finally {
  c.release();
  await db.close();
}
