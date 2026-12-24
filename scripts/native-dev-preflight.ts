import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { migrationPlan, migrationStatus } from "../src/backend/migrations.ts";
async function main() {
  const config = configuration();
  if (config.production)
    throw Error("npm run dev requires APP_ENV=development or test.");
  const db = database(config);
  try {
    const c = await db.connection();
    try {
      const ledger = await migrationStatus(c),
        plan = await migrationPlan();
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
        throw Error(
          "Database schema is not current. Run npm run db:status and npm run db:migrate; startup never migrates.",
        );
      console.log(
        `Development: url=${config.origin}; database=${config.database}; migrations=${ledger.length}; checkout=${config.developmentCheckout ? "mock (non-charging)" : "disabled"}; mail=${config.environment["MAIL_TRANSPORT"]}; worker=${config.mailQueueEnabled ? "supervised" : "disabled"}`,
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
      : "Database preflight failed; check DB_HOST/DB_PORT/DB_NAME/account permissions.",
  );
  process.exitCode = 1;
});
