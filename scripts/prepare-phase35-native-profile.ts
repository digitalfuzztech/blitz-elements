import assert from "node:assert/strict";
import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { join } from "node:path";
assert.ok(
  process.platform === "win32" &&
    process.argv.includes("--isolated-profile-approved"),
);
const root = join(
    process.env["LOCALAPPDATA"]!,
    "BlitzElements/typescript-migration",
  ),
  file = join(root, "final-complete.json");
if (!existsSync(file)) {
  const source = JSON.parse(readFileSync(join(root, "test.json"), "utf8"));
  writeFileSync(
    file,
    JSON.stringify(
      {
        ...source,
        DB_NAME: "blitz_typescript_final_complete_test",
        APP_URL: "http://localhost:3196",
        BLITZ_TEST_CONFIG_FILE: file,
      },
      null,
      2,
    ),
    { mode: 0o600 },
  );
}
console.log(
  "Private native regression profile ready for isolated blitz_typescript_final_complete_test; no database operation performed.",
);
