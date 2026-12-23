import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { testConfiguration } from "./migration-test-config.ts";
const cfg = testConfiguration();
assert.equal(cfg.database, "blitz_typescript_migration_test");
assert.ok(process.argv.includes("--isolated-profile-approved"));
const source = JSON.parse(
  readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"]!, "utf8"),
);
const file = join(
  process.env["LOCALAPPDATA"]!,
  "BlitzElements/typescript-migration/artifact-phase34.json",
);
writeFileSync(
  file,
  JSON.stringify(
    {
      ...source,
      APP_URL: "http://localhost:3196",
      BLITZ_TEST_CONFIG_FILE: file,
    },
    null,
    2,
  ),
  { mode: 0o600 },
);
console.log(
  "Isolated artifact profile prepared at typescript-migration/artifact-phase34.json; port 3196; primary development remains on 3001.",
);
