import type { Environment } from "./config.ts";

export const phase3FixtureDatabases = [
  "blitz_phase3_test",
  "blitz_phase3_regression_test",
  "blitz_phase34_test",
  "blitz_phase35_test",
  "blitz_phase35_regression_test",
  "blitz_phase3_final_regression_test",
];
// Operator/private configuration only; no request parameter participates.
export function primaryDevelopmentAuthorized(env: Environment = process.env) {
  return (
    process.platform === "win32" &&
    env["APP_ENV"] === "development" &&
    env["APP_URL"] === "http://localhost:3001" &&
    env["DB_NAME"] === "blitz-new-dev-testing" &&
    env["DB_HOST"] === "127.0.0.1" &&
    env["DB_PORT"] === "3306" &&
    env["BLITZ_FOUNDATION_LOCAL"] === "1" &&
    env["FOUNDATION_LOCAL_XAMPP"] === "1" &&
    env["BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED"] === "1" &&
    !env["BLITZ_TEST_CONFIG_FILE"] &&
    env["BLITZ_PHASE3_TEST_AUTHORIZED"] !== "1"
  );
}
