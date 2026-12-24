// Narrow correction of a newly copied QA email-history pointer. Original
// primary audit rows are immutable and source history remains untouched.
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import { createConnection, type RowDataPacket } from "mysql2/promise";
import { configuration } from "../src/backend/config.ts";
async function main() {
  assert.ok(
    process.platform === "win32" &&
      process.argv.includes("--approved-local-preservation"),
  );
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const env = JSON.parse(readFileSync(join(root, "native/owner.json"), "utf8"));
  const proof = JSON.parse(
    readFileSync(join(root, "consolidation/preservation-result.json"), "utf8"),
  );
  const backup = JSON.parse(
    readFileSync(join(proof.verifiedBackup, "../verification.json"), "utf8"),
  );
  const cfg = configuration(env);
  assert.ok(cfg.localDevelopment && cfg.database === "blitz-new-dev-testing");
  const options = { ...cfg.connection, dateStrings: true };
  const dst = await createConnection(options),
    src = await createConnection({ ...options, database: "blitz_phase3_test" }),
    old = await createConnection({
      ...options,
      database: backup.restoreDatabase,
    });
  try {
    await src.query("SET SESSION TRANSACTION READ ONLY");
    await old.query("SET SESSION TRANSACTION READ ONLY");
    const [max] = await old.query<RowDataPacket[]>(
      "SELECT MAX(id) AS max_id FROM be_audit_events",
    );
    const [qa] = await src.execute<RowDataPacket[]>(
      "SELECT mc.id FROM be_mock_checkouts mc JOIN be_orders o ON o.id=mc.order_id JOIN be_users u ON u.id=o.user_id WHERE u.email=? AND mc.customer_name='Authorized SMTP Acceptance'",
      [env.BLITZ_PHASE31_SMTP_RECIPIENTS],
    );
    assert.equal(qa.length, 1);
    await dst.beginTransaction();
    const [rows] = await dst.execute<RowDataPacket[]>(
      "SELECT id,event,resource_id FROM be_audit_events WHERE actor_id=? AND resource_id LIKE ? FOR UPDATE",
      [proof.newIds.user, String(qa[0]?.["id"]) + "/%"],
    );
    assert.equal(rows.length, 1);
    const row = rows[0]!;
    assert.ok(
      Number(row["id"]) > Number(max[0]?.["max_id"]) &&
        row["event"] === "checkout_confirmation_email_queued",
    );
    // Keep an explicit cutover audit marker, without the excluded QA pointer.
    await dst.execute(
      "UPDATE be_audit_events SET event='development.qa_history_excluded',resource_id=NULL,business_id=?,created_at=UTC_TIMESTAMP() WHERE id=? AND actor_id=?",
      [proof.newIds.business, row["id"], proof.newIds.user],
    );
    await dst.commit();
    console.log(
      "Excluded one newly copied QA email-history pointer; retained a transparent cutover audit marker. No original primary/source audit row changed or deleted.",
    );
  } catch (e) {
    await dst.rollback();
    throw e;
  } finally {
    await dst.end();
    await src.end();
    await old.end();
  }
}
main().catch(() => {
  console.error(
    "Scoped QA history correction stopped; sensitive details suppressed.",
  );
  process.exitCode = 1;
});
