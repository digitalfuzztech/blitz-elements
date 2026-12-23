import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative } from "node:path";
import { configuration, type Environment } from "../src/backend/config.ts";

export function testConfiguration(
  path = process.env["BLITZ_TEST_CONFIG_FILE"],
) {
  if (
    !path ||
    (process.env["BLITZ_MIGRATION_TEST_AUTHORIZED"] !== "1" &&
      process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] !== "1") ||
    process.platform !== "win32"
  )
    throw new Error("Explicit isolated local test authorization required.");
  const resolved = realpathSync(path);
  const rel = relative(realpathSync(process.cwd()), resolved);
  if (!rel.startsWith("..") && !isAbsolute(rel))
    throw new Error("Test configuration must be outside the repository.");
  const env = JSON.parse(readFileSync(resolved, "utf8")) as Environment;
  if (
    env["APP_ENV"] !== "test" ||
    !(
      ([
        "blitz_typescript_migration_test",
        "blitz_typescript_final_complete_test",
      ].includes(env["DB_NAME"] ?? "") &&
        process.env["BLITZ_MIGRATION_TEST_AUTHORIZED"] === "1") ||
      ([
        "blitz_phase3_test",
        "blitz_phase3_regression_test",
        "blitz_phase34_test",
        "blitz_phase35_test",
        "blitz_phase35_regression_test",
        "blitz_phase3_final_regression_test",
      ].includes(env["DB_NAME"] ?? "") &&
        process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] === "1")
    ) ||
    env["DB_HOST"] !== "127.0.0.1" ||
    env["DB_PORT"] !== "3306" ||
    env["DB_USERNAME"] !== "root" ||
    env["DB_PASSWORD"] !== "" ||
    env["DATABASE_URL"] ||
    env["DB_DATABASE"]
  )
    throw new Error("Isolated database tuple mismatch.");
  // Ordinary runtime configuration never accepts the test root exception.
  const config = configuration({ ...env, DB_PASSWORD: "test-validation-only" });
  return {
    ...config,
    localXampp: true,
    isolatedMigrationTest: true,
    connection: { ...config.connection, password: "" },
  };
}
