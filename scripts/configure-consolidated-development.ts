import { approvedRecipients } from "./historical-recipient-policy.ts";
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { configuration } from "../src/backend/config.ts";
import { phase3MailMode } from "../src/backend/phase3-mail-policy.ts";
const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
assert.ok(
  process.platform === "win32" &&
    process.argv.includes("--approved-local-preservation"),
);
const file = join(root, "native/owner.json");
const owner = JSON.parse(readFileSync(file, "utf8"));
const smtp = JSON.parse(
  readFileSync(join(root, "phase3/smtp-manual.json"), "utf8"),
);
const result = JSON.parse(
  readFileSync(join(root, "consolidation/preservation-result.json"), "utf8"),
);
assert.ok(
  result.subscriberTransferred &&
    result.originalPrimaryRecordsIdentical &&
    result.migrations === 16,
);
const key = owner.MFA_ENCRYPTION_KEY;
const updated = {
  ...owner,
  BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED: "1",
  BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED: "1",
  BLITZ_PHASE31_SMTP_RECIPIENTS: smtp.BLITZ_PHASE31_SMTP_RECIPIENTS,
  MAIL_TRANSPORT: "smtp",
  MAIL_SENDER_CONFIRMED: "1",
};
for (const name of [
  "MAIL_HOST",
  "MAIL_PORT",
  "MAIL_ENCRYPTION",
  "MAIL_USERNAME",
  "MAIL_PASSWORD",
  "MAIL_FROM",
  "MAIL_FROM_NAME",
  "MAIL_REPLY_TO",
])
  updated[name] = smtp[name];
assert.ok(
  configuration(updated).developmentCheckout &&
    phase3MailMode(updated) === "smtp" &&
    approvedRecipients(updated).length === 1 &&
    updated.MFA_ENCRYPTION_KEY === key,
);
writeFileSync(
  join(root, "consolidation/owner-before-consolidation.json"),
  JSON.stringify(owner, null, 2),
  { mode: 0o600 },
);
writeFileSync(file, JSON.stringify(updated, null, 2), { mode: 0o600 });
console.log(
  "Canonical owner profile configured: primary database, authorized non-charging checkout, recipient-restricted SMTP; original encryption key preserved.",
);
