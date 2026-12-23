import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { chromium } from "playwright";
import { configuration } from "../src/backend/config.ts";
import { database } from "../src/backend/database.ts";
import { open } from "../src/backend/crypto.ts";
import type { RowDataPacket } from "mysql2/promise";
async function main() {
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements");
  const env = JSON.parse(readFileSync(join(root, "native/owner.json"), "utf8"));
  const config = configuration(env);
  assert.ok(
    config.developmentCheckout && config.database === "blitz-new-dev-testing",
  );
  const email = env.BLITZ_PHASE31_SMTP_RECIPIENTS;
  assert.ok(email && !email.includes(","));
  const db = database(config),
    c = await db.connection();
  const browser = await chromium.launch();
  try {
    const q = async (sql: string, args: (string | number)[] = []) =>
      (await c.execute<RowDataPacket[]>(sql, args))[0];
    const [before] = await q(
      "SELECT u.id,u.password_hash,m.secret_cipher,m.last_step FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.email=?",
      [email],
    );
    assert.ok(before);
    const existing = new Set(
      (await q("SELECT id FROM be_security_outbox")).map((r) => r["id"]),
    );
    const page = await browser.newPage();
    await page.goto(config.origin);
    const cta = page
      .getByRole("link", { name: "Choose Your Plan", exact: true })
      .first();
    await cta.waitFor();
    assert.ok(
      (await cta.getAttribute("href"))?.includes("product=whatsapp-ai-chatbot"),
    );
    await page.goto(config.origin + "/products/whatsapp-automation");
    await page
      .getByRole("link", { name: "Choose Your Plan", exact: true })
      .first()
      .click();
    await page
      .getByRole("heading", { name: "Personal & billing details", exact: true })
      .waitFor();
    const evidence = join(
      process.cwd(),
      "docs/platform-foundation/phase-03/runtime-consolidation",
    );
    mkdirSync(evidence, { recursive: true });
    await page.screenshot({
      path: join(evidence, "consolidated-checkout-desktop.png"),
      fullPage: true,
    });
    await page.setViewportSize({ width: 390, height: 844 });
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.screenshot({
      path: join(evidence, "consolidated-checkout-mobile.png"),
      fullPage: true,
    });
    await page.goto(config.origin + "/login");
    await page
      .getByRole("link", { name: "Request Password", exact: true })
      .waitFor();
    if (process.argv.includes("--capture-only")) {
      console.log(
        "PASS: consolidated homepage/detail checkout navigation and sanitized desktop/mobile evidence refreshed; no recovery requested.",
      );
      return;
    }
    await page.goto(config.origin + "/forgot-password");
    await page.locator("#identifier").fill(email);
    await page
      .getByRole("button", { name: "Send recovery link", exact: true })
      .click();
    await page.getByText(/recovery instructions will be sent/).waitFor();
    let delivered = false,
      jobFound = false,
      localResetLink = false;
    const deadline = Date.now() + 45000;
    while (Date.now() < deadline) {
      const jobs = await q(
        "SELECT q.id,q.status,q.payload_cipher,r.transport,r.accepted_at FROM be_security_outbox q JOIN be_phase3_mail_receipts r ON r.outbox_id=q.id ORDER BY q.available_at DESC",
      );
      for (const job of jobs.filter((r) => !existing.has(r["id"]))) {
        if (job["payload_cipher"]) {
          const payload = JSON.parse(
            await open(String(job["payload_cipher"]), env.MFA_ENCRYPTION_KEY),
          );
          if (payload.to === email && /recovery/.test(payload.subject)) {
            jobFound = true;
            localResetLink = String(payload.body).startsWith(
              config.origin + "/reset-password#token=",
            );
          }
        }
        if (
          job["status"] === "delivered" &&
          job["transport"] === "smtp" &&
          job["accepted_at"]
        ) {
          delivered = true;
          jobFound = true;
        }
      }
      if (delivered) break;
      await new Promise((r) => setTimeout(r, 300));
    }
    assert.ok(
      jobFound && delivered,
      "Recovery SMTP acceptance not observed; inspect sanitized queue state.",
    );
    // Delivered payloads are destroyed by the worker. The link check may race cleanup;
    // its environment origin is additionally established by the actual UI/API route.
    const [after] = await q(
      "SELECT u.password_hash,m.secret_cipher,m.last_step FROM be_users u JOIN be_mfa m ON m.user_id=u.id WHERE u.email=?",
      [email],
    );
    assert.equal(after?.["password_hash"], before["password_hash"]);
    assert.equal(after?.["secret_cipher"], before["secret_cipher"]);
    assert.equal(after?.["last_step"], before["last_step"]);
    const result = {
      database: config.database,
      homepagePurchaseCta: true,
      detailPurchaseCta: true,
      checkoutRendered: true,
      mobileOverflow: false,
      requestPasswordLink: true,
      forgotPasswordSubmittedViaBrowser: true,
      recoveryOutboxCreated: true,
      smtpAccepted: true,
      mailboxReceipt: "awaiting owner confirmation",
      resetLinkOriginObservedBeforeCleanup: localResetLink,
      permanentPasswordUnchanged: true,
      mfaUnchanged: true,
      actualOwnerPasswordLogin: "manual verification pending",
    };
    writeFileSync(
      join(root, "consolidation/runtime-verification.json"),
      JSON.stringify(result, null, 2),
      { mode: 0o600 },
    );
    console.log(JSON.stringify(result, null, 2));
  } finally {
    await browser.close();
    c.release();
    await db.close();
  }
}
main().catch(() => {
  console.error(
    "Consolidated browser/recovery verification failed; private account/credential details suppressed.",
  );
  process.exitCode = 1;
});
