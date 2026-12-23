import { configuration } from "../src/backend/config.ts";
import { loadNativeEnvironment } from "./native-environment.mjs";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import { migrationPlan, migrationStatus } from "../src/backend/migrations.ts";
import { phase3Enabled } from "../src/backend/purchase-onboarding.ts";
import { phase3MailMode } from "../src/backend/phase3-mail-policy.ts";
async function main() {
  loadNativeEnvironment();
  const config = process.env["BLITZ_TEST_CONFIG_FILE"]
    ? testConfiguration()
    : configuration();
  if (config.production)
    throw Error(
      "Production configuration is not permitted in development startup.",
    );
  const db = database(config);
  try {
    const c = await db.connection();
    try {
      const ledger = await migrationStatus(c),
        plan = await migrationPlan();
      const commerce = phase3Enabled(config);
      if (
        commerce &&
        (!plan
          .filter((p) => Number(p.version.slice(0, 3)) <= 16)
          .every((p) =>
            ledger.some(
              (r) =>
                r["version"] === p.version &&
                r["checksum"] === p.checksum &&
                r["completed_at"],
            ),
          ) ||
          ledger.some(
            (r) =>
              !plan.some(
                (p) =>
                  p.version === r["version"] &&
                  p.checksum === r["checksum"] &&
                  r["completed_at"],
              ),
          ))
      )
        throw Error(
          "Development schema incomplete; use the reviewed migration procedure, never automatic startup migrations.",
        );
      console.log(
        `Native development: environment=${config.mode}; database=${config.database}; migrations=${ledger.length}; url=${config.origin}; checkout=${commerce ? "enabled (non-charging)" : "disabled"}; mail=${phase3MailMode() ?? "unconfigured"}; worker=${commerce ? "supervised" : "disabled"}; phase34=${ledger.some((r) => r["version"] === "017_assisted_recovery_and_product_testing.sql" && r["completed_at"]) ? "enabled" : "awaiting approved migration"}`,
      );
    } finally {
      c.release();
    }
  } finally {
    await db.close();
  }
}
main().catch(() => {
  console.error(
    "Development configuration/schema preflight failed. No automatic migrations performed.",
  );
  process.exitCode = 1;
});
