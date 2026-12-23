import { readFileSync, writeFileSync, existsSync } from "node:fs";
import { spawn } from "node:child_process";
import { once } from "node:events";
import assert from "node:assert/strict";
import { chromium } from "playwright";
import { generate } from "otplib";
import { join } from "node:path";
import type { RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { database } from "../src/backend/database.ts";
import {
  approvedRecipients,
  phase3MailMode,
} from "../src/backend/phase3-mail-policy.ts";
import { open, randomHex } from "../src/backend/crypto.ts";

const delay = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
let stage = "preflight";

async function main() {
  const path = join(
    process.env["LOCALAPPDATA"]!,
    "BlitzElements/phase3/smtp-manual.json",
  );
  let profile: Record<string, string>;
  try {
    profile = JSON.parse(readFileSync(path, "utf8"));
  } catch {
    throw Error("Review private SMTP profile locally; contents redacted.");
  }
  const recipients = approvedRecipients(profile);
  if (phase3MailMode(profile) !== "smtp" || recipients.length !== 1)
    throw Error(
      "One explicitly authorized private SMTP recipient is required.",
    );
  process.env["BLITZ_PHASE3_TEST_AUTHORIZED"] = "1";
  const config = testConfiguration(path);
  if (config.database !== "blitz_phase3_test")
    throw Error("Exact isolated Phase 3 database required.");
  const db = database(config),
    c = await db.connection();
  try {
    const [rows] = await c.execute<RowDataPacket[]>(
      "SELECT u.status,EXISTS(SELECT 1 FROM be_platform_roles r WHERE r.user_id=u.id) AS platform_admin,p.password_set_at IS NOT NULL AS permanent_password,p.business_id IS NOT NULL AS business,EXISTS(SELECT 1 FROM be_mfa m WHERE m.user_id=u.id AND m.verified_at IS NOT NULL) AS mfa FROM be_users u LEFT JOIN be_purchase_onboarding p ON p.user_id=u.id WHERE u.email=?",
      [recipients[0]!],
    );
    if (!process.argv.includes("--run")) {
      console.log(
        JSON.stringify({
          isolatedDatabase: config.database,
          approvedRecipients: recipients.length,
          identityExists: rows.length > 0,
          identity: rows[0] ?? null,
          credentials: "redacted",
          smtpPerformed: false,
        }),
      );
      return;
    }
    if (
      rows[0] &&
      (Number(rows[0]["platform_admin"]) ||
        Number(rows[0]["permanent_password"]) ||
        Number(rows[0]["business"]) ||
        Number(rows[0]["mfa"]))
    )
      throw Error(
        "Existing activated identity preserved; manual ownership required.",
      );
    const recipient = recipients[0]!;
    const directory = join(
      process.env["LOCALAPPDATA"]!,
      "BlitzElements/phase3",
    );
    const reportPath = join(directory, "live-acceptance.json"),
      controlPath = join(directory, "live-acceptance-control.json");
    const report = {
      database: config.database,
      run: randomHex(8),
      registrationReceiptConfirmed: false,
      remainingReceiptConfirmed: false,
      stages: [] as string[],
      smtp: [] as { subject: string; accepted: boolean }[],
      applicationStopped: false,
    };
    const save = () =>
      writeFileSync(reportPath, JSON.stringify(report, null, 2), {
        mode: 0o600,
      });
    writeFileSync(
      controlPath,
      JSON.stringify({ run: report.run, registrationReceiptConfirmed: false }),
      { mode: 0o600 },
    );
    const checkpoint = (name: string) => {
      stage = name;
      report.stages.push(name);
      save();
      console.log("PASS " + name);
    };
    const gate = async () => {
      console.log("WAITING_OWNER_REGISTRATION_RECEIPT");
      const deadline = Date.now() + 1200000;
      while (Date.now() < deadline) {
        if (existsSync(controlPath)) {
          let value: { run?: string; registrationReceiptConfirmed?: boolean };
          try {
            value = JSON.parse(
              readFileSync(controlPath, "utf8").replace(/^\uFEFF/, ""),
            );
          } catch {
            throw Error("Invalid private acceptance control.");
          }
          if (
            value.run === report.run &&
            value.registrationReceiptConfirmed === true
          ) {
            report.registrationReceiptConfirmed = true;
            save();
            return;
          }
        }
        await delay(500);
      }
      throw Error("Owner receipt confirmation pending.");
    };
    const origin = config.origin;
    let occupied = false;
    try {
      await fetch(origin, { signal: AbortSignal.timeout(1000) });
      occupied = true;
    } catch {
      /* Must start our own supervised session. */
    }
    if (occupied) throw Error("Port 3001 is occupied; no process stopped.");
    const child = spawn(process.execPath, ["scripts/dev-node.mjs"], {
      env: {
        ...process.env,
        ...profile,
        BLITZ_NATIVE_ENV_FILE: path,
        BLITZ_TEST_CONFIG_FILE: path,
        BLITZ_PHASE3_TEST_AUTHORIZED: "1",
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
    const query = async (sql: string, args: (string | number)[] = []) => {
      const [result] = await c.execute<RowDataPacket[]>(sql, args);
      return result;
    };
    const seen = new Set<string>();
    for (const row of await query(
      "SELECT outbox_id FROM be_phase3_mail_receipts WHERE transport='smtp'",
    ))
      seen.add(String(row["outbox_id"]));
    const observed = new Map<
      string,
      { id: string; subject: string; body: string }
    >();
    let stopping = false;
    async function watchMail(pattern: RegExp, bodyPattern?: RegExp) {
      const deadline = Date.now() + 60000;
      while (Date.now() < deadline && !stopping) {
        for (const row of await query(
          "SELECT q.id,q.payload_cipher FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE r.transport='smtp' AND q.payload_cipher IS NOT NULL ORDER BY q.available_at DESC LIMIT 60",
        )) {
          const id = String(row["id"]);
          if (seen.has(id)) continue;
          const mail = JSON.parse(
            await open(
              String(row["payload_cipher"]),
              profile["MFA_ENCRYPTION_KEY"]!,
            ),
          ) as { to: string; subject: string; body: string };
          assert.ok(
            mail.to.toLowerCase() === recipient,
            "Recipient policy mismatch; contents suppressed.",
          );
          seen.add(id);
          observed.set(id, { id, subject: mail.subject, body: mail.body });
        }
        for (const [id, mail] of observed) {
          if (
            pattern.test(mail.subject) &&
            (!bodyPattern || bodyPattern.test(mail.body))
          ) {
            observed.delete(id);
            return mail;
          }
        }
        await delay(25);
      }
      throw Error(
        "Expected encrypted outbox message not observed; contents suppressed.",
      );
    }
    async function accepted(mail: { id: string; subject: string }) {
      const deadline = Date.now() + 90000;
      while (Date.now() < deadline) {
        const [row] = await query(
          "SELECT q.status,q.attempts,r.accepted_at FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id WHERE q.id=?",
          [mail.id],
        );
        if (row?.["accepted_at"] && row["status"] === "delivered") {
          report.smtp.push({ subject: mail.subject, accepted: true });
          save();
          console.log("SMTP_ACCEPTED " + mail.subject);
          return;
        }
        if (
          row?.["status"] === "expired" ||
          (Number(row?.["attempts"]) > 0 && row?.["status"] === "pending")
        )
          throw Error(
            "SMTP attempt failed or retry pending; inspect sanitized queue diagnostics.",
          );
        await delay(100);
      }
      throw Error("SMTP acceptance pending.");
    }
    const post = async (route: string, data: Record<string, unknown>) =>
      page.evaluate(
        async ({ route, data }) => {
          const session = await (await fetch("/api/v1/auth/session")).json();
          const r = await fetch("/api/v1" + route, {
            method: "POST",
            headers: {
              "Content-Type": "application/json",
              "X-CSRF-Token": session.csrfToken,
            },
            body: JSON.stringify(data),
          });
          return { status: r.status, body: await r.json() };
        },
        { route, data },
      );
    const login = async (password: string) => {
      await page.goto(origin + "/login");
      await page
        .getByLabel("Email or Business Login ID", { exact: true })
        .fill(recipient);
      await page.getByLabel("Password", { exact: true }).fill(password);
      await page.getByRole("button", { name: "Sign In", exact: true }).click();
    };
    let lastOtp = "";
    const otp = async (secret: string) => {
      let code = await generate({ secret });
      while (code === lastOtp) {
        await delay(500);
        code = await generate({ secret });
      }
      lastOtp = code;
      return code;
    };
    try {
      stage = "supervised native startup";
      for (let i = 0; i < 150; i++) {
        if (child.exitCode !== null)
          throw Error(
            "Supervised native application stopped; private output suppressed.",
          );
        try {
          if ((await fetch(origin + "/api/v1/auth/session")).ok) break;
        } catch {
          // The owned listener may still be starting; never print request data.
        }
        await delay(200);
      }
      await page.goto(origin);
      await page
        .getByRole("link", { name: "Choose Your Plan", exact: true })
        .first()
        .click();
      await page
        .getByRole("heading", {
          name: "Personal & billing details",
          exact: true,
        })
        .waitFor();
      await page.goto(origin + "/products/whatsapp-automation");
      await page
        .getByRole("link", { name: "Choose Your Plan", exact: true })
        .first()
        .click();
      await page
        .getByRole("heading", {
          name: "Personal & billing details",
          exact: true,
        })
        .waitFor();
      checkpoint("homepage and product-detail plan preselection");
      await page
        .getByLabel("Full name", { exact: true })
        .fill("Authorized SMTP Acceptance");
      await page.getByLabel("Personal email", { exact: true }).fill(recipient);
      await page
        .getByLabel("Billing address", { exact: true })
        .fill("Isolated acceptance billing address");
      await page
        .getByRole("textbox", { name: "Phone", exact: true })
        .fill("9841234567");
      await page
        .getByRole("combobox", { name: "Country", exact: true })
        .click();
      await page
        .getByPlaceholder("Search country", { exact: true })
        .fill("Nepal");
      await page.getByRole("option", { name: "Nepal", exact: true }).click();
      await page.locator("input[name=terms]").check();
      const quoteResponse = page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === "/api/v1/phase3/checkout" &&
          r.request().method() === "POST",
      );
      await page
        .getByRole("button", { name: "Continue to payment", exact: true })
        .click();
      const quote = await (await quoteResponse).json();
      assert.ok(
        quote.snapshot?.amount_minor >= 0 && quote.snapshot?.duration_days > 0,
      );
      const purchaseMail = watchMail(
        /development purchase confirmation|Activate Your Account/,
      );
      void purchaseMail.catch(() => {});
      await page
        .getByRole("button", {
          name: "Complete checkout — no charge",
          exact: true,
        })
        .click();
      await page
        .getByRole("heading", { name: "Your order is complete", exact: true })
        .waitFor();
      await accepted(await purchaseMail);
      const order = await post("/phase3/order", { checkoutId: quote.id });
      assert.equal(order.status, 200);
      assert.equal(order.body.status, "paid");
      assert.equal(order.body.delivery.state, "smtp_accepted");
      assert.equal(
        order.body.snapshot.amount_minor,
        quote.snapshot.amount_minor,
      );
      assert.equal(order.body.mock, true);
      checkpoint(
        "non-charging checkout reconciliation and truthful SMTP status",
      );
      const requestPassword = async () => {
        const watch = watchMail(/Temporary Password|Activate Your Account/);
        void watch.catch(() => {});
        await page.goto(origin + "/login");
        await page
          .getByRole("link", { name: "Request Password", exact: true })
          .click();
        await page
          .getByLabel("Personal purchase email", { exact: true })
          .fill(recipient);
        await page
          .getByRole("button", { name: "Request Password", exact: true })
          .click();
        const mail = await watch;
        await accepted(mail);
        const token = /token=([a-f0-9]{64})/.exec(mail.body)?.[1],
          credential = /Temporary Password: ([a-f0-9]{36})/.exec(
            mail.body,
          )?.[1];
        if (!token || !credential)
          throw Error(
            "Protected registration payload incomplete; contents suppressed.",
          );
        return { token, credential };
      };
      let setup = await requestPassword();
      checkpoint(
        "pending identity reused and registration verification/Temporary Password accepted by SMTP",
      );
      await gate();
      await page.goto(origin + "/purchase/verify#token=" + setup.token);
      await page
        .getByRole("button", { name: "Verify email", exact: true })
        .click();
      await page
        .getByRole("heading", { name: "Email verified", exact: true })
        .waitFor();
      assert.equal(
        (
          await page.evaluate(
            async () => await (await fetch("/api/v1/auth/session")).json(),
          )
        ).stage,
        "anonymous",
      );
      const [before] = await query(
        "SELECT p.user_id,c.verified_at,e.expires_at FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id JOIN be_contacts c ON c.user_id=u.id JOIN be_entitlements e ON e.order_id=p.order_id WHERE u.email=?",
        [recipient],
      );
      const user = String(before!["user_id"]);
      const [cooldown] = await query(
        "SELECT issued_at FROM be_onboarding_reissue_limits WHERE user_id=?",
        [user],
      );
      while (
        cooldown &&
        Math.floor(Date.now() / 1000) - Number(cooldown["issued_at"]) < 61
      )
        await delay(500);
      const previous = setup.credential;
      setup = await requestPassword();
      assert.ok(setup.credential !== previous);
      const [after] = await query(
        "SELECT c.verified_at,e.expires_at FROM be_purchase_onboarding p JOIN be_contacts c ON c.user_id=p.user_id JOIN be_entitlements e ON e.order_id=p.order_id WHERE p.user_id=?",
        [user],
      );
      assert.equal(after!["verified_at"], before!["verified_at"]);
      assert.equal(after!["expires_at"], before!["expires_at"]);
      assert.equal(
        (
          await post("/auth/login", {
            identifier: recipient,
            password: previous,
          })
        ).status,
        401,
      );
      await login(setup.credential);
      await page.waitForURL("**/onboarding");
      assert.equal(
        await page.getByLabel("Business name", { exact: true }).count(),
        0,
      );
      checkpoint(
        "verification, replacement invalidation and restricted onboarding login",
      );
      const password = "Acceptance-Aa1!" + randomHex(16);
      const confirmation = watchMail(/permanent password established/);
      void confirmation.catch(() => {});
      await page
        .getByLabel("Permanent password", { exact: true })
        .fill(password);
      await page
        .getByLabel("Confirm permanent password", { exact: true })
        .fill(password);
      await page
        .getByRole("button", { name: "Save password & continue", exact: true })
        .click();
      await page.waitForURL("**/security/verify");
      await accepted(await confirmation);
      const enroll = page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === "/api/v1/auth/mfa/enroll" &&
          r.request().method() === "POST",
      );
      await page
        .getByRole("button", { name: "Set up authenticator", exact: true })
        .click();
      const enrollment = await (await enroll).json();
      const secret = String(enrollment.manualKey);
      await page
        .getByLabel("Authenticator code", { exact: true })
        .fill(await otp(secret));
      await page
        .getByRole("button", { name: "Verify second factor", exact: true })
        .click();
      await page
        .getByRole("button", { name: "I have saved my codes", exact: true })
        .click();
      await page.waitForURL("**/onboarding");
      checkpoint(
        "permanent-password confirmation and mandatory MFA enrollment",
      );
      await page
        .getByRole("combobox", { name: "Business type", exact: true })
        .click();
      await page
        .getByRole("option", {
          name: "Retail and Commerce · Bookshop",
          exact: true,
        })
        .click();
      await page
        .getByLabel("Business name", { exact: true })
        .fill("SMTP Acceptance Bookshop");
      await page
        .getByLabel("Business address", { exact: true })
        .fill("Isolated acceptance business address");
      await page
        .getByLabel("Business contact email", { exact: true })
        .fill("business-contact@example.invalid");
      await page
        .getByLabel("Business Phone", { exact: true })
        .fill("9841234568");
      const completion = watchMail(/business setup complete/);
      void completion.catch(() => {});
      await page
        .getByRole("button", { name: "Create business workspace", exact: true })
        .click();
      await page.waitForURL("**/business");
      await page
        .getByRole("heading", { name: "SMTP Acceptance Bookshop", exact: true })
        .waitFor();
      await accepted(await completion);
      const dashboard = await page.evaluate(
        async () => await (await fetch("/api/v1/phase3/dashboard")).json(),
      );
      assert.equal(dashboard.modulesAvailable, false);
      assert.ok(
        dashboard.purchases.some(
          (p: { snapshot: string }) =>
            JSON.parse(p.snapshot).amount_minor === quote.snapshot.amount_minor,
        ),
      );
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL("**/login");
      await login(password);
      await page.waitForURL("**/security/verify");
      await page
        .getByLabel("Authenticator code", { exact: true })
        .fill(await otp(secret));
      await page
        .getByRole("button", { name: "Verify second factor", exact: true })
        .click();
      await page.waitForURL("**/business");
      checkpoint("genuine owner dashboard and logout/password/MFA sign-in");
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL("**/login");
      const [mfaBefore] = await query(
        "SELECT secret_cipher FROM be_mfa WHERE user_id=?",
        [user],
      );
      const recovery = watchMail(/account recovery/);
      void recovery.catch(() => {});
      await page.goto(origin + "/forgot-password");
      await page
        .getByLabel("Email or Business Login ID", { exact: true })
        .fill(recipient);
      await page
        .getByRole("button", { name: "Send recovery link", exact: true })
        .click();
      const recoveryMail = await recovery;
      await accepted(recoveryMail);
      const resetToken = /token=([a-f0-9]{64})/.exec(recoveryMail.body)?.[1];
      if (!resetToken)
        throw Error("Recovery token missing; protected payload suppressed.");
      const recovered = "Recovered-Aa1!" + randomHex(16);
      await page.goto(origin + "/reset-password#token=" + resetToken);
      await page.getByLabel("New password", { exact: true }).fill(recovered);
      await page
        .getByLabel("Confirm password", { exact: true })
        .fill(recovered);
      const security = watchMail(/account security/, /password was recovered/);
      void security.catch(() => {});
      const resetResponse = page.waitForResponse(
        (r) =>
          new URL(r.url()).pathname === "/api/v1/auth/reset-password" &&
          r.request().method() === "POST",
      );
      await page
        .getByRole("button", { name: "Update password", exact: true })
        .click();
      assert.equal((await resetResponse).status(), 200);
      await accepted(await security);
      const [mfaAfter] = await query(
        "SELECT secret_cipher FROM be_mfa WHERE user_id=?",
        [user],
      );
      assert.ok(mfaBefore!["secret_cipher"] === mfaAfter!["secret_cipher"]);
      await login(recovered);
      await page.waitForURL("**/security/verify");
      await page
        .getByLabel("Authenticator code", { exact: true })
        .fill(await otp(secret));
      await page
        .getByRole("button", { name: "Verify second factor", exact: true })
        .click();
      await page.waitForURL("**/business");
      await page.getByRole("button", { name: "Sign out", exact: true }).click();
      await page.waitForURL("**/login");
      checkpoint(
        "Forgot Password recovery, security notification, preserved MFA and recovered login",
      );
    } finally {
      stopping = true;
      await context.close();
      await browser.close();
      child.kill("SIGTERM");
      if (child.exitCode === null)
        await Promise.race([once(child, "exit"), delay(10000)]);
      for (let i = 0; i < 50; i++) {
        try {
          await fetch(origin, { signal: AbortSignal.timeout(500) });
          await delay(200);
        } catch {
          report.applicationStopped = true;
          break;
        }
      }
      save();
      assert.ok(
        report.applicationStopped,
        "Owned native session did not stop.",
      );
    }
    console.log("SMTP_WORKFLOWS_ACCEPTED_AWAITING_FINAL_OWNER_RECEIPT");
  } finally {
    c.release();
    await db.close();
  }
}
main().catch((error: unknown) => {
  const location =
    error instanceof Error
      ? /phase31-live-smtp\.ts:(\d+)/.exec(error.stack ?? "")?.[1]
      : undefined;
  console.error(
    "Private SMTP acceptance failed at " +
      stage +
      " (line " +
      (location ?? "unavailable") +
      "); sensitive details suppressed.",
  );
  process.exitCode = 1;
});
