import { configuration } from "../src/backend/config.ts";
import { protectedRecovery } from "../src/backend/protected-recovery.ts";
import { isAbsolute, relative } from "node:path";
import { realpathSync } from "node:fs";
import {
  randomHex,
  passwordHash,
  passwordVerify,
  passwordNeedsRehash,
} from "../src/backend/crypto.ts";
import { loadNativeEnvironment } from "./native-environment.mjs";
import { database } from "../src/backend/database.ts";
import { deliverOne } from "../src/backend/mail.ts";
import {
  provisionAdministrator,
  provisionIdentity,
  provisionLocalAdministrator,
  updateInvitation,
} from "../src/backend/provisioning.ts";
import { readFileSync } from "node:fs";
import { publishPlan, productContract } from "../src/backend/products.ts";
import { khalti } from "../src/backend/integrations.ts";
import { applyPayment } from "../src/backend/payments.ts";
import type { RowDataPacket } from "mysql2/promise";
import {
  applyMigrations,
  migrationPlan,
  migrationStatus,
} from "../src/backend/migrations.ts";

const [command, ...flags] = process.argv.slice(2);
loadNativeEnvironment();
try {
  if (command === "crypto:check") {
    const password = randomHex(),
      hash = await passwordHash(password);
    if (
      passwordNeedsRehash(hash) ||
      !(await passwordVerify(hash, password)) ||
      (await passwordVerify(hash, password + "wrong"))
    )
      throw Error("Password compatibility check failed.");
    console.log(
      "Portable Argon2id check passed: v=19, m=65536 KiB, t=3, p=1. No database accessed.",
    );
  } else if (command === "migrations:plan")
    console.log(JSON.stringify(await migrationPlan(), null, 2));
  else {
    const config =
      process.env["APP_ENV"] === "test" &&
      process.env["BLITZ_MIGRATION_TEST_AUTHORIZED"] === "1" &&
      flags.includes("--isolated-test-approved")
        ? (await import("./migration-test-config.ts")).testConfiguration()
        : configuration();
    const supported = [
      "config:check",
      "db:check",
      "migrations:status",
      "migrations:apply",
      "catalog:inspect",
      "mail:process",
      "admin:inspect",
      "admin:invite",
      "protected:recover",
      "identity:invite",
      "admin:local-provision",
      "invitations:resend",
      "invitations:revoke",
      "plan:create",
      "plan:configure",
      "payments:reconcile",
    ];
    if (!command || !supported.includes(command))
      throw new Error("Unknown command.");
    if (
      [
        "admin:invite",
        "protected:recover",
        "identity:invite",
        "admin:local-provision",
        "invitations:resend",
        "invitations:revoke",
        "plan:create",
        "plan:configure",
        "payments:reconcile",
      ].includes(command) &&
      (!flags.includes("--allow-write") ||
        !flags.includes(`--database=${config.database}`) ||
        (config.production && !flags.includes("--production-approved")))
    )
      throw Error("Explicit target and production write approval required.");
    if (command === "migrations:apply") {
      if (
        !flags.includes("--allow-write") ||
        !flags.includes("--backup-confirmed") ||
        !flags.includes(`--database=${config.database}`)
      )
        throw new Error("Explicit write, backup and target approval required.");
      if (config.production && !flags.includes("--production-approved"))
        throw new Error("Production approval required.");
      if (
        config.database === "blitz-new-dev-testing" &&
        !flags.includes("--owner-transition-approved")
      )
        throw new Error(
          "Owner database migration writes are blocked during migration.",
        );
    }
    if (
      (command === "admin:local-provision" ||
        (["protected:recover"].includes(command ?? "") &&
          config.database === "blitz-new-dev-testing")) &&
      !flags.includes("--owner-transition-approved")
    )
      throw Error("Owner write approval required.");
    if (
      command === "protected:recover" &&
      (!flags.includes("--protected-recovery-approved") ||
        !flags.includes("--independent-review-confirmed") ||
        !flags.includes("--backup-confirmed"))
    )
      throw Error(
        "Separate protected recovery, backup and independent reviewer approval required.",
      );
    if (
      command === "mail:process" &&
      (!flags.includes("--allow-write") ||
        !flags.includes(`--database=${config.database}`) ||
        (config.production && !flags.includes("--production-approved")))
    )
      throw Error("Explicit queue write approval required.");
    if (command === "config:check")
      console.log("Configuration valid. No connection attempted.");
    else {
      const db = database(config);
      try {
        const client = await db.connection();
        try {
          const option = (name: string) =>
            flags
              .find((v) => v.startsWith("--" + name + "="))
              ?.slice(name.length + 3) ?? "";
          if (command === "plan:configure") {
            const definition: unknown = JSON.parse(
              readFileSync(option("definition"), "utf8"),
            );
            if (
              !definition ||
              typeof definition !== "object" ||
              Array.isArray(definition)
            )
              throw Error("Invalid plan definition.");
            console.log(
              "Published append-only feature set " +
                (await publishPlan(
                  client,
                  option("plan"),
                  definition as Record<string, unknown>,
                )),
            );
          }
          if (command === "protected:recover") {
            const file = option("definition");
            if (!file || !isAbsolute(file))
              throw Error("Absolute private recovery definition required.");
            const resolved = realpathSync(file),
              inside = relative(realpathSync(process.cwd()), resolved);
            if (!inside.startsWith("..") && !isAbsolute(inside))
              throw Error(
                "Recovery definitions must remain outside the project/runtime working directory.",
              );
            const definition: unknown = JSON.parse(
              readFileSync(resolved, "utf8"),
            );
            if (
              !definition ||
              typeof definition !== "object" ||
              Array.isArray(definition)
            )
              throw Error("Invalid private recovery definition.");
            console.log(
              JSON.stringify(
                await protectedRecovery(
                  client,
                  config,
                  definition as Record<string, unknown>,
                ),
              ),
            );
          }
          if (command === "plan:create") {
            const product = option("product"),
              name = option("name"),
              amount = option("amount-minor"),
              currency = option("currency"),
              days = option("duration-days");
            if (
              !productContract.products.some((p) => p.id === product) ||
              !name ||
              name.length > 120 ||
              !/^\d+$/.test(amount) ||
              BigInt(amount) < 1n ||
              !/^[A-Z]{3}$/.test(currency) ||
              !/^\d+$/.test(days) ||
              Number(days) < 1 ||
              Number(days) > 3650
            )
              throw Error("Invalid draft plan.");
            await client.execute(
              "INSERT INTO be_plans(product_code,name,amount_minor,currency,duration_days,enabled) VALUES (?,?,?,?,?,0)",
              [product, name, amount, currency, Number(days)],
            );
            console.log("Draft disabled plan added; no entitlements created.");
          }
          if (command === "payments:reconcile") {
            const [orders] = await client.query<RowDataPacket[]>(
              "SELECT o.*,p.provider_reference FROM be_orders o JOIN be_payments p ON p.order_id=o.id WHERE o.status IN ('pending','paid') AND p.provider_reference IS NOT NULL ORDER BY p.updated_at LIMIT 50",
            );
            const provider = khalti();
            for (const order of orders)
              await applyPayment(
                client,
                order,
                await provider.lookup(String(order["provider_reference"])),
              );
            console.log("Bounded private reconciliation complete.");
          }
          if (command === "admin:inspect") {
            const [r] = await client.query(
              "SELECT c.email,u.status,r.role,r.enabled FROM be_contacts c JOIN be_users u ON u.id=c.user_id JOIN be_platform_roles r ON r.user_id=u.id ORDER BY c.email,r.role",
            );
            console.log(JSON.stringify(r, null, 2));
          }
          if (command === "identity:invite") {
            const path = flags
              .find((v) => v.startsWith("--definition="))
              ?.slice(13);
            if (!path) throw Error("Private invitation definition required.");
            const definition: unknown = JSON.parse(readFileSync(path, "utf8"));
            if (
              !definition ||
              typeof definition !== "object" ||
              Array.isArray(definition)
            )
              throw Error("Invalid invitation definition.");
            console.log(
              JSON.stringify(
                await provisionIdentity(
                  client,
                  definition as Record<string, unknown>,
                  config.origin,
                ),
              ),
            );
          }
          if (command === "admin:local-provision") {
            const path = option("definition");
            if (!path)
              throw Error("Private local administrator definition required.");
            const data: unknown = JSON.parse(readFileSync(path, "utf8"));
            if (!data || typeof data !== "object" || Array.isArray(data))
              throw Error("Invalid definition.");
            console.log(
              JSON.stringify(
                await provisionLocalAdministrator(
                  client,
                  config,
                  data as Record<string, unknown>,
                ),
              ),
            );
          }
          if (command === "admin:invite") {
            const option = (key: string) =>
              flags
                .find((v) => v.startsWith("--" + key + "="))
                ?.slice(key.length + 3) ?? "";
            console.log(
              JSON.stringify(
                await provisionAdministrator(
                  client,
                  {
                    role: option("role"),
                    contactEmail: option("email"),
                    name: option("name"),
                  },
                  config.origin,
                ),
              ),
            );
          }
          if (
            command === "invitations:resend" ||
            command === "invitations:revoke"
          ) {
            const id =
              flags.find((v) => v.startsWith("--invitation="))?.slice(13) ?? "";
            console.log(
              JSON.stringify(
                await updateInvitation(
                  client,
                  id,
                  command.endsWith("resend") ? "resend" : "revoke",
                  config.origin,
                ),
              ),
            );
          }
          if (command === "mail:process") {
            let count = 0;
            while (count < 20 && (await deliverOne(client))) count++;
            console.log(`Processed ${count} bounded queue jobs.`);
          }
          if (command === "db:check") {
            await client.query("SELECT 1");
            console.log("Database connection verified.");
          }
          if (command === "migrations:status")
            console.log(JSON.stringify(await migrationStatus(client), null, 2));
          if (command === "migrations:apply") {
            await applyMigrations(client);
            console.log("Migrations complete.");
          }
          if (command === "catalog:inspect") {
            for (const table of ["be_products", "be_features", "be_plans"]) {
              const [rows] = await client.query(`SELECT * FROM ${table}`);
              console.log(JSON.stringify({ table, rows }));
            }
          }
        } finally {
          client.release();
        }
      } finally {
        await db.close();
      }
    }
  }
} catch {
  console.error(
    "Command failed. Check private configuration, migration history and explicit target approvals. No automatic recovery performed.",
  );
  process.exitCode = 1;
}
