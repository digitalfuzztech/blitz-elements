// Private configuration operation only. Never authorizes recipients from HTTP input.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync, renameSync, unlinkSync } from "node:fs";
import { join } from "node:path";
import { configuration } from "../src/backend/config.ts";
import { approvedRecipients } from "../src/backend/phase3-mail-policy.ts";
assert.ok(
  process.platform === "win32" && process.argv.includes("--owner-approved"),
);
const email = process.argv
  .find((v) => v.startsWith("--recipient="))
  ?.slice(12)
  .trim()
  .toLowerCase();
assert.ok(email);
const file = join(
    process.env["LOCALAPPDATA"]!,
    "BlitzElements/native/owner.json",
  ),
  profile = JSON.parse(readFileSync(file, "utf8")),
  cfg = configuration(profile);
assert.ok(
  cfg.localXampp &&
    cfg.database === "blitz-new-dev-testing" &&
    cfg.mode === "development",
);
const before = approvedRecipients(profile),
  candidate = [...new Set([...before, email])];
assert.ok(candidate.length <= 10);
profile.BLITZ_PHASE31_SMTP_RECIPIENTS = candidate.join(",");
assert.deepEqual(approvedRecipients(profile), candidate);
const temporary = file + ".recipient-update-" + process.pid;
try {
  writeFileSync(temporary, JSON.stringify(profile, null, 2), {
    mode: 0o600,
    flag: "wx",
  });
  renameSync(temporary, file);
} finally {
  try {
    unlinkSync(temporary);
  } catch {
    /* Atomic rename already removed the temporary file. */
  }
}
console.log(
  "Private recipient authorization updated. Restart the foreground development session to load it. No mail or database operation was performed.",
);
