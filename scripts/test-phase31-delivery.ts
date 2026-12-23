import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { execFile } from "node:child_process";
import { promisify } from "node:util";
import type { RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import { enqueue, deliverOne } from "../src/backend/mail.ts";
const config = testConfiguration();
if (config.database !== "blitz_phase3_regression_test")
  throw Error("Exact isolated Phase 3 database required.");
const env = {
  ...process.env,
  ...JSON.parse(readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"]!, "utf8")),
  MAIL_TRANSPORT: "spool",
};
const db = database(config),
  c = await db.connection();
try {
  const id = await enqueue(
    c,
    "delivery-fixture@example.invalid",
    "Temporary Password delivery check",
    "Controlled capture transport fixture; no real credentials.",
    env,
  );
  const [enqueuedReceipt] = await c.execute<RowDataPacket[]>(
    "SELECT transport,accepted_at FROM be_phase3_mail_receipts WHERE outbox_id=?",
    [id],
  );
  assert.equal(
    enqueuedReceipt[0]?.["transport"],
    "spool",
    "Shared enqueue must register delivery metadata for recovery/security jobs.",
  );
  assert.equal(enqueuedReceipt[0]?.["accepted_at"], null);
  let claimed = false;
  for (let retry = 0; retry < 100 && !claimed; retry++) {
    claimed = await deliverOne(
      c,
      env,
      async () => {
        throw Error("Controlled transport failure");
      },
      [id],
    );
    if (!claimed) await new Promise((resolve) => setTimeout(resolve, 50));
  }
  assert.ok(
    claimed,
    "Competing worker did not release the queue lock in time.",
  );
  const [failed] = await c.execute<RowDataPacket[]>(
    "SELECT status,attempts,payload_cipher FROM be_security_outbox WHERE id=?",
    [id],
  );
  assert.equal(failed[0]!["status"], "pending");
  assert.equal(Number(failed[0]!["attempts"]), 1);
  assert.ok(failed[0]!["payload_cipher"]);
  await c.execute(
    "UPDATE be_security_outbox SET available_at=UNIX_TIMESTAMP() WHERE id=?",
    [id],
  );
  const run = promisify(execFile);
  await Promise.all(
    [1, 2].map(() =>
      run(
        process.execPath,
        [
          "--import",
          "tsx",
          "scripts/phase3-mail-worker.ts",
          "--once",
          "--outbox-id",
          id,
        ],
        { env, timeout: 30000 },
      ),
    ),
  );
  const [delivered] = await c.execute<RowDataPacket[]>(
    "SELECT q.status,r.transport,r.accepted_at,(SELECT COUNT(*) FROM be_mail_attempts a WHERE a.outbox_id=q.id AND a.outcome='delivered') AS successes FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE q.id=?",
    [id],
  );
  assert.equal(delivered[0]!["status"], "delivered");
  assert.equal(delivered[0]!["transport"], "spool");
  assert.ok(delivered[0]!["accepted_at"]);
  assert.equal(Number(delivered[0]!["successes"]), 1);
  const expired = await enqueue(
    c,
    "expired-fixture@example.invalid",
    "Expiry fixture",
    "Non-secret fixture.",
    env,
  );
  await c.execute("UPDATE be_security_outbox SET expires_at=0 WHERE id=?", [
    expired,
  ]);
  await run(
    process.execPath,
    ["--import", "tsx", "scripts/phase3-mail-worker.ts", "--once"],
    { env, timeout: 30000 },
  );
  const [cleaned] = await c.execute<RowDataPacket[]>(
    "SELECT status,payload_cipher FROM be_security_outbox WHERE id=?",
    [expired],
  );
  assert.equal(cleaned[0]!["status"], "expired");
  assert.equal(cleaned[0]!["payload_cipher"], null);
  console.log(
    "PASS: real isolated queue failure/retry persistence, two overlapping capture workers, one delivery receipt, and expired payload cleanup. No SMTP used.",
  );
} finally {
  c.release();
  await db.close();
}
