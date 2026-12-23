// Private acceptance for the owner's already-activated isolated subscriber.
// Never resets its password/MFA or consumes an emailed recovery token.
import assert from "node:assert/strict";
import { readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createConnection } from "node:net";
import { chromium } from "playwright";
import type { RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import {
  approvedRecipients,
  phase3MailMode,
} from "../src/backend/phase3-mail-policy.ts";
import { enqueue } from "../src/backend/mail.ts";
import { open } from "../src/backend/crypto.ts";

const delay = (milliseconds: number) =>
  new Promise((resolve) => setTimeout(resolve, milliseconds));
async function portInUse() {
  const results = await Promise.all(
    ["127.0.0.1", "::1"].map(
      (host) =>
        new Promise<boolean>((resolve) => {
          const socket = createConnection({ host, port: 3001 });
          socket.once("connect", () => {
            socket.destroy();
            resolve(true);
          });
          socket.once("error", () => {
            socket.destroy();
            resolve(false);
          });
          socket.setTimeout(500, () => {
            socket.destroy();
            resolve(true);
          });
        }),
    ),
  );
  return results.some(Boolean);
}
let stage = "private authorization";
async function main() {
  const directory = join(process.env["LOCALAPPDATA"]!, "BlitzElements/phase3");
  const profilePath = join(directory, "smtp-manual.json");
  const profile = JSON.parse(readFileSync(profilePath, "utf8")) as Record<
    string,
    string
  >;
  const receipt = JSON.parse(
    readFileSync(join(directory, "live-acceptance.json"), "utf8"),
  ) as { registrationReceiptConfirmed?: boolean };
  if (receipt.registrationReceiptConfirmed !== true)
    throw Error("Owner mailbox receipt confirmation is required first.");
  const recipients = approvedRecipients(profile);
  if (
    phase3MailMode(profile) !== "smtp" ||
    recipients.length !== 1 ||
    profile["APP_URL"] !== "http://localhost:3001"
  )
    throw Error("Exact authorized local SMTP profile required.");
  process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] = "1";
  const config = testConfiguration(profilePath);
  if (config.database !== "blitz_phase3_test")
    throw Error("Isolated Phase 3 database required.");
  const env = { ...process.env, ...profile };
  const db = database(config),
    c = await db.connection();
  const query = async (sql: string, args: (string | number)[] = []) => {
    const [rows] = await c.execute<RowDataPacket[]>(sql, args);
    return rows;
  };
  try {
    const [before] = await query(
      "SELECT u.id,u.password_hash,m.secret_cipher,p.password_set_at FROM be_users u JOIN be_purchase_onboarding p ON p.user_id=u.id JOIN be_mfa m ON m.user_id=u.id WHERE u.email=? AND u.status='active' AND p.password_set_at IS NOT NULL AND m.verified_at IS NOT NULL AND NOT EXISTS(SELECT 1 FROM be_platform_roles r WHERE r.user_id=u.id)",
      [recipients[0]!],
    );
    if (!before)
      throw Error(
        "Eligible existing subscriber required; administrators are excluded.",
      );
    const user = String(before["id"]);
    if (await portInUse())
      throw Error("Port 3001 occupied; existing application preserved.");
    const child = spawn(process.execPath, ["scripts/dev-node.mjs"], {
      env: {
        ...env,
        BLITZ_NATIVE_ENV_FILE: profilePath,
        BLITZ_TEST_CONFIG_FILE: profilePath,
      },
      stdio: ["ignore", "pipe", "pipe"],
      detached: false,
      windowsHide: true,
    });
    child.stdout.on("data", () => {});
    child.stderr.on("data", () => {});
    const browser = await chromium.launch({ headless: true });
    const context = await browser.newContext();
    const page = await context.newPage();
    page.setDefaultTimeout(30000);
    await page.addInitScript("globalThis.__name=(fn)=>fn;");
    const result = {
      database: config.database,
      approvedRecipients: 1,
      permanentNoticeSmtpAccepted: false,
      recoverySmtpAccepted: false,
      credentialsPreserved: false,
      mailboxReceiptConfirmed: false,
      applicationStopped: false,
    };
    const save = () =>
      writeFileSync(
        join(directory, "existing-account-mail-verification.json"),
        JSON.stringify(result, null, 2),
        { mode: 0o600 },
      );
    let stopping = false;
    const awaitAccepted = async (id: string) => {
      const deadline = Date.now() + 90000;
      while (Date.now() < deadline && !stopping) {
        const [row] = await query(
          "SELECT q.status,q.attempts,r.accepted_at FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE q.id=?",
          [id],
        );
        if (row?.["status"] === "delivered" && row["accepted_at"]) return;
        if (
          row?.["status"] === "expired" ||
          (row?.["status"] === "pending" && Number(row["attempts"]) > 0)
        )
          throw Error("Delivery failed or retry pending.");
        await delay(100);
      }
      throw Error("SMTP acceptance pending.");
    };
    try {
      stage = "owned native startup";
      for (let i = 0; i < 150; i++) {
        if (child.exitCode !== null)
          throw Error("Owned native startup failed.");
        try {
          const owner = JSON.parse(
            readFileSync(
              join(
                process.env["LOCALAPPDATA"]!,
                "BlitzElements/native/session.json",
              ),
              "utf8",
            ).replace(/^\uFEFF/, ""),
          ) as { watchedOwners?: { pid: number }[] };
          if (!owner.watchedOwners?.some((entry) => entry.pid === child.pid)) {
            await delay(200);
            continue;
          }
          if ((await fetch(config.origin + "/api/v1/auth/session")).ok) break;
        } catch {
          /* Listener is not ready yet. */
        }
        await delay(200);
      }
      stage = "persisted setup-notice resend";
      // Re-send a factual notice of the recorded setup event, not a new password
      // change. It contains no password or token and has fresh queue expiry.
      await c.beginTransaction();
      let notice: string;
      try {
        const [event] = await query(
          "SELECT p.password_set_at FROM be_purchase_onboarding p WHERE p.user_id=? AND EXISTS(SELECT 1 FROM be_audit_events a WHERE a.actor_id=p.user_id AND a.event='onboarding_permanent_password_set') FOR UPDATE",
          [user],
        );
        if (!event?.["password_set_at"])
          throw Error("Recorded setup event required.");
        notice = await enqueue(
          c,
          recipients[0]!,
          "Blitz Elements permanent password established",
          `This is a requested reminder of your recorded account security event. A permanent password was established on ${String(event["password_set_at"])} UTC. Your password and authenticator have not been changed by this reminder.\nReview account security if this was unexpected: ${config.origin}/account/security`,
          env,
        );
        await c.execute(
          "INSERT INTO be_audit_events(event,resource_id) VALUES ('onboarding_security_notice_resent_by_operator',?)",
          [user],
        );
        await c.commit();
      } catch (error) {
        await c.rollback();
        throw error;
      }
      await awaitAccepted(notice);
      result.permanentNoticeSmtpAccepted = true;
      save();
      console.log(
        "SMTP_ACCEPTED recorded permanent-password security notice; no credential changed.",
      );
      stage = "normal Forgot Password request";
      const [baselineRows] = await c.query<RowDataPacket[]>(
        "SELECT outbox_id FROM be_phase3_mail_receipts WHERE transport='smtp'",
      );
      const baseline = new Set(
        baselineRows.map((row) => String(row["outbox_id"])),
      );
      const watchRecovery = async () => {
        const deadline = Date.now() + 60000;
        while (Date.now() < deadline && !stopping) {
          for (const row of await query(
            "SELECT q.id,q.payload_cipher FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE r.transport='smtp' AND q.payload_cipher IS NOT NULL",
          )) {
            if (baseline.has(String(row["id"]))) continue;
            const mail = JSON.parse(
              await open(
                String(row["payload_cipher"]),
                profile["MFA_ENCRYPTION_KEY"]!,
              ),
            ) as { to: string; subject: string };
            if (
              mail.to.toLowerCase() === recipients[0] &&
              mail.subject === "Blitz Elements account recovery"
            )
              return String(row["id"]);
          }
          await delay(25);
        }
        throw Error("Recovery email was not observed; contents suppressed.");
      };
      const pending = watchRecovery();
      void pending.catch(() => {});
      await page.goto(config.origin + "/forgot-password");
      await page
        .getByLabel("Email or Business Login ID", { exact: true })
        .fill(recipients[0]!);
      await page
        .getByRole("button", { name: "Send recovery link", exact: true })
        .click();
      await awaitAccepted(await pending);
      result.recoverySmtpAccepted = true;
      const [after] = await query(
        "SELECT u.password_hash,m.secret_cipher FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.id=?",
        [user],
      );
      assert.ok(
        after &&
          before["password_hash"] === after["password_hash"] &&
          before["secret_cipher"] === after["secret_cipher"],
        "Existing credentials must remain unchanged.",
      );
      result.credentialsPreserved = true;
      save();
      console.log(
        "SMTP_ACCEPTED Forgot Password link; token unconsumed, password and MFA preserved.",
      );
    } finally {
      stopping = true;
      await context.close();
      await browser.close();
      child.kill("SIGTERM");
      if (child.exitCode === null)
        await Promise.race([once(child, "exit"), delay(10000)]);
      for (let i = 0; i < 50; i++) {
        if (!(await portInUse())) {
          result.applicationStopped = true;
          break;
        }
        await delay(200);
      }
      save();
      assert.ok(
        result.applicationStopped,
        "Owned native session did not stop.",
      );
    }
  } finally {
    c.release();
    await db.close();
  }
}
main().catch(() => {
  console.error(
    "Existing-account mail acceptance blocked at " +
      stage +
      "; sensitive details suppressed.",
  );
  process.exitCode = 1;
});
