// A capture-only probe: delivery must come from the foreground application's
// owned worker, never from this script or a second delivery process.
import assert from "node:assert/strict";
import type { RowDataPacket } from "mysql2/promise";
import { loadNativeEnvironment } from "./native-environment.mjs";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import { enqueue } from "../src/backend/mail.ts";

loadNativeEnvironment();
const config = testConfiguration();
if (
  config.database !== "blitz_phase3_test" ||
  process.env["MAIL_TRANSPORT"] !== "spool"
)
  throw Error("Exact isolated Phase 3 capture profile required.");
const db = database(config),
  c = await db.connection();
try {
  const id = await enqueue(
    c,
    "lifecycle-probe@example.invalid",
    "Local lifecycle worker probe",
    "Controlled private capture fixture. No credentials or external delivery.",
  );
  let delivered = false;
  const deadline = Date.now() + 20000;
  while (Date.now() < deadline) {
    const [rows] = await c.execute<RowDataPacket[]>(
      "SELECT q.status,r.transport,r.accepted_at FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE q.id=?",
      [id],
    );
    if (
      rows[0]?.["status"] === "delivered" &&
      rows[0]["transport"] === "spool" &&
      rows[0]["accepted_at"]
    ) {
      delivered = true;
      break;
    }
    await new Promise((resolve) => setTimeout(resolve, 100));
  }
  assert.ok(
    delivered,
    "Foreground application's owned mail worker did not capture the fixture.",
  );
  console.log(
    "PASS: foreground worker delivered its private capture probe; no SMTP used.",
  );
} finally {
  c.release();
  await db.close();
}
