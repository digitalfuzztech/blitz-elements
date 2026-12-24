import { readFileSync, realpathSync } from "node:fs";
import { isAbsolute, relative } from "node:path";
import { loopbackHost } from "../src/backend/development-policy.ts";
import { configuration } from "../src/backend/config.ts";
export function testConfiguration(path = process.env["TEST_ENV_FILE"]) {
  if (!path) throw Error("An explicit isolated TEST_ENV_FILE is required.");
  const resolved = realpathSync(path),
    inside = relative(realpathSync(process.cwd()), resolved);
  if (!inside.startsWith("..") && !isAbsolute(inside))
    throw Error("Keep private test configuration outside the repository.");
  const env = JSON.parse(readFileSync(resolved, "utf8"));
  if (
    env.APP_ENV !== "test" ||
    env.MAIL_TRANSPORT !== "spool" ||
    !loopbackHost(env.DB_HOST ?? "") ||
    !/_test$/.test(env.DB_NAME ?? "")
  )
    throw Error(
      "Test configuration requires a dedicated *_test database and capture transport.",
    );
  return configuration(env);
}
