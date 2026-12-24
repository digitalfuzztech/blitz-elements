import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import {
  applyMigrations,
  migrationPlan,
  migrationStatus,
} from "../src/backend/migrations.ts";
import { seedDatabase } from "../src/backend/seeding.ts";
async function main() {
  const config = configuration(),
    command = process.argv[2],
    flags = process.argv.slice(3);
  if (!["check", "status", "migrate", "seed"].includes(command ?? ""))
    throw Error("Unknown database command.");
  console.log(
    `Database: environment=${config.mode}; host=${config.connection.host}; port=${config.connection.port}; name=${config.database}`,
  );
  if (
    config.production &&
    ["migrate", "seed"].includes(command!) &&
    (!flags.includes("--production-approved") ||
      !flags.includes("--backup-confirmed") ||
      !flags.includes("--database=" + config.database))
  )
    throw Error(
      "Production writes require --production-approved --backup-confirmed --database=CONFIGURED_NAME.",
    );
  const db = database(config);
  try {
    const c = await db.connection();
    try {
      if (command === "check") {
        console.log("Database identity and connection valid.");
        return;
      }
      if (command === "migrate") await applyMigrations(c);
      const plan = await migrationPlan(),
        ledger = await migrationStatus(c);
      if (command === "seed") {
        if (
          ledger.length !== plan.length ||
          !plan.every((p) =>
            ledger.some(
              (r) =>
                r["version"] === p.version &&
                r["checksum"] === p.checksum &&
                r["completed_at"],
            ),
          )
        )
          throw Error("Run npm run db:migrate before seeding.");
        console.log(JSON.stringify(await seedDatabase(c, config), null, 2));
      } else
        console.log(
          JSON.stringify(
            plan.map((p) => ({
              version: p.version,
              status: ledger.find((r) => r["version"] === p.version)
                ? ledger.find((r) => r["version"] === p.version)?.[
                    "checksum"
                  ] !== p.checksum
                  ? "CHECKSUM_MISMATCH"
                  : ledger.find((r) => r["version"] === p.version)?.[
                        "completed_at"
                      ]
                    ? "applied"
                    : "PARTIAL"
                : "pending",
            })),
            null,
            2,
          ),
        );
    } finally {
      c.release();
    }
  } finally {
    await db.close();
  }
}
main().catch((e) => {
  console.error(
    e instanceof Error && !("sql" in e)
      ? e.message
      : "Database operation failed (" +
          String(e?.code ?? "unavailable") +
          "). Check configured account/schema; no automatic repair was attempted.",
  );
  process.exitCode = 1;
});
