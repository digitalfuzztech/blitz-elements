import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdirSync, readFileSync, readdirSync } from "node:fs";
import { join } from "node:path";
import { chromium, type Page, type BrowserContext } from "playwright";
import { generate } from "otplib";
import { PNG } from "pngjs";
import type { RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { assertArtifactPort } from "./assert-artifact-port.ts";
import { database } from "../src/backend/database.ts";
import { deliverOne } from "../src/backend/mail.ts";
import { randomHex, open } from "../src/backend/crypto.ts";

let step = "initialization";
const secrets = new Set<string>();
async function main() {
  const config = testConfiguration();
  await assertArtifactPort(config.origin);
  if (config.database !== "blitz_phase3_regression_test")
    throw Error("Exact isolated Phase 3 database required.");
  const privateConfig = JSON.parse(
    readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"]!, "utf8"),
  ) as Record<string, string>;
  const env = {
    ...process.env,
    ...privateConfig,
    APP_ENV: "test",
    BLITZ_PHASE3_TEST_AUTHORIZED: "1",
    BLITZ_PHASE3_MOCK_ENABLED: "1",
    MAIL_TRANSPORT: "spool",
    HOST: "127.0.0.1",
    NITRO_HOST: "127.0.0.1",
    PORT: new URL(config.origin).port,
    NITRO_PORT: new URL(config.origin).port,
  };
  const db = database(config),
    c = await db.connection();
  await c.execute("DELETE FROM be_rate_limits");
  let child = spawn(process.execPath, [".output/server/index.mjs"], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  let output = "";
  child.stdout.on("data", (b) => (output += String(b)));
  child.stderr.on("data", (b) => (output += String(b)));
  const browser = await chromium.launch({ headless: true });
  let context: BrowserContext | undefined;
  let diagnosticsPage: Page | undefined;
  const evidence = join(
    process.cwd(),
    "docs/platform-foundation/phase-03/screenshots",
  );
  mkdirSync(evidence, { recursive: true });
  const q = async (sql: string, args: (string | number)[] = []) => {
    const [r] = await c.execute<RowDataPacket[]>(sql, args);
    return r;
  };
  const newPage = async () => {
    context = await browser.newContext();
    const page = await context.newPage();
    diagnosticsPage = page;
    await page.addInitScript("globalThis.__name=(fn)=>fn;");
    page.setDefaultTimeout(20000);
    return page;
  };
  const post = async (
    page: Page,
    path: string,
    data: Record<string, unknown>,
  ) =>
    page.evaluate(
      async ({ path, data }) => {
        const state = await (await fetch("/api/v1/auth/session")).json();
        const result = await fetch("/api/v1" + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrfToken,
          },
          body: JSON.stringify(data),
        });
        return { status: result.status, body: await result.json() };
      },
      { path, data },
    );
  const screenshot = async (page: Page, name: string) => {
    const cookie = page.getByRole("button", {
      name: "Essential only",
      exact: true,
    });
    if (await cookie.isVisible()) await cookie.click();
    await page.evaluate(() => window.scrollTo(0, 0));
    await page.waitForTimeout(100);
    await page.screenshot({
      path: join(evidence, name + ".png"),
      fullPage: true,
      maskColor: "#e2e8f0",
      mask: [
        page.locator("input[type=password]"),
        page.locator("[aria-label='Manual setup key']"),
        page.locator("img[alt*='authenticator']"),
        page.locator("[aria-label='Recovery codes']"),
      ],
    });
  };
  const responsive = async (page: Page, label: string) => {
    assert.equal(
      await page
        .locator("main input:not([type=hidden]), main select")
        .evaluateAll(
          (elements) =>
            elements.filter(
              (element) =>
                element.getClientRects().length > 0 &&
                !(element as HTMLInputElement).labels?.length &&
                !element.getAttribute("aria-label"),
            ).length,
        ),
      0,
      label + " inputs have accessible names",
    );
    for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 950 });
      await page.waitForTimeout(80);
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${label} overflows at ${width}`,
      );
    }
    await page.setViewportSize({ width: 1280, height: 950 });
  };
  const address = "browser-p3-" + randomHex(6) + "@example.invalid";
  const password = "Browser-Permanent-" + randomHex(8) + "!";
  secrets.add(password);
  async function capture() {
    const [record] = await q(
      "SELECT p.outbox_id,p.user_id FROM be_purchase_onboarding p JOIN be_users u ON u.id=p.user_id WHERE u.email=?",
      [address],
    );
    if (!record) throw Error("Registration not persisted");
    for (let i = 0; i < 100; i++) {
      const [job] = await q(
        "SELECT status FROM be_security_outbox WHERE id=?",
        [record["outbox_id"]],
      );
      if (job?.["status"] === "delivered") break;
      await deliverOne(c, env);
    }
    let captured: { body: string; html: string } | undefined;
    for (const file of readdirSync(privateConfig["MAIL_SPOOL_PATH"]!)) {
      if (!file.endsWith(".json")) continue;
      const mail = JSON.parse(
        readFileSync(join(privateConfig["MAIL_SPOOL_PATH"]!, file), "utf8"),
      );
      if (mail.deliveryId === record["outbox_id"]) captured = mail;
    }
    if (!captured) throw Error("Private capture missing");
    const token = /token=([a-f0-9]{64})/.exec(captured.body)?.[1],
      credential = /Temporary Password: ([a-f0-9]{36})/.exec(
        captured.body,
      )?.[1];
    if (!token || !credential)
      throw Error("Capture fields missing; contents redacted");
    secrets.add(token);
    secrets.add(credential);
    assert.ok(
      captured.html.includes(credential),
      "HTML contains the setup credential for the intended recipient",
    );
    return { token, credential, user: String(record["user_id"]) };
  }
  try {
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null)
        throw Error("Artifact exited; runtime output redacted");
      try {
        const r = await fetch(config.origin);
        if (r.status === 200) break;
      } catch {
        /* The foreground artifact has not bound its listener yet. */
      }
      await new Promise((r) => setTimeout(r, 200));
    }
    let page = await newPage();
    const badAssets = new Set<string>();
    page.on("response", (response) => {
      if (
        response.status() >= 400 &&
        /\.(css|js|png|webp|svg|woff2)$/.test(new URL(response.url()).pathname)
      )
        badAssets.add(new URL(response.url()).pathname);
    });
    step = "homepage and product purchase navigation";
    await page.goto(config.origin);
    await page
      .getByRole("link", { name: "Choose Your Plan", exact: true })
      .first()
      .waitFor();
    const cta = page
      .getByRole("link", { name: "Choose Your Plan", exact: true })
      .first();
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
    await page
      .getByRole("button", { name: "Back to plans", exact: true })
      .click();
    step = "network failure and product selection";
    await page.route("**/api/v1/phase3/plans", (route) =>
      route.abort("failed"),
    );
    await page.goto(config.origin + "/purchase");
    await page.getByRole("alert").waitFor();
    await page.unroute("**/api/v1/phase3/plans");
    await page.route("**/api/v1/phase3/plans", (route) =>
      route.fulfill({
        status: 503,
        contentType: "application/json",
        body: JSON.stringify({
          error: {
            code: "service_unavailable",
            message: "Controlled server failure",
          },
        }),
      }),
    );
    await page.reload();
    await page.getByRole("alert").waitFor();
    await page.unroute("**/api/v1/phase3/plans");
    await page.reload();
    await page
      .getByRole("button", { name: "Choose Task Manager", exact: true })
      .waitFor();
    await responsive(page, "plan selection");
    await screenshot(page, "01-plans");
    await page
      .getByRole("button", { name: "Choose Task Manager", exact: true })
      .focus();
    await page.keyboard.press("Enter");
    await page
      .getByLabel("Full name", { exact: true })
      .fill("Development Subscriber");
    await page.getByLabel("Personal email", { exact: true }).fill(address);
    await page
      .getByRole("textbox", { name: "Phone", exact: true })
      .fill("9841234567");
    await page
      .getByLabel("Billing address", { exact: true })
      .fill("Isolated billing address");
    await page.getByRole("combobox", { name: "Country", exact: true }).click();
    await page
      .getByPlaceholder("Search country", { exact: true })
      .fill("United Kingdom");
    await page.keyboard.press("ArrowDown");
    await page.keyboard.press("Enter");
    assert.ok(
      (
        await page
          .getByRole("combobox", { name: "Dialing code", exact: true })
          .textContent()
      )?.includes("+44"),
    );
    await page
      .getByRole("combobox", { name: "Dialing code", exact: true })
      .click();
    await page
      .getByPlaceholder("Search dialing code", { exact: true })
      .fill("United States");
    await page
      .getByRole("option", { name: "+1 United States", exact: true })
      .click();
    assert.ok(
      (
        await page
          .getByRole("combobox", { name: "Country", exact: true })
          .textContent()
      )?.includes("United Kingdom"),
    );
    await page
      .getByRole("textbox", { name: "Phone", exact: true })
      .fill("2025550123");
    await page.locator("input[name=terms]").check();
    await responsive(page, "checkout");
    await screenshot(page, "02-checkout");
    await page.setViewportSize({ width: 390, height: 844 });
    await screenshot(page, "02-checkout-mobile");
    await page.setViewportSize({ width: 1280, height: 950 });
    step = "checkout network failure and retry";
    await page.route("**/api/v1/phase3/checkout", (route) =>
      route.abort("failed"),
    );
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await page.getByRole("alert").waitFor();
    await page.unroute("**/api/v1/phase3/checkout");
    await page.getByRole("button", { name: "Continue to payment" }).click();
    await page
      .getByRole("heading", { name: "Complete your checkout" })
      .waitFor();
    await responsive(page, "mock payment");
    await screenshot(page, "03-mock-payment");
    step = "interrupted payment confirmation";
    await page.route("**/api/v1/phase3/payment", async (route) => {
      await route.fetch();
      await route.abort("failed");
    });
    await page
      .getByRole("button", {
        name: "Complete checkout — no charge",
        exact: true,
      })
      .click();
    await page.getByRole("alert").waitFor();
    await page.unroute("**/api/v1/phase3/payment");
    await page
      .getByRole("button", {
        name: "Complete checkout — no charge",
        exact: true,
      })
      .click();
    await page
      .getByRole("heading", {
        name: "Your order is complete",
        exact: true,
      })
      .waitFor();
    const financialBefore = await q(
      "SELECT o.id,o.status,e.id AS entitlement_id,e.expires_at FROM be_orders o JOIN be_entitlements e ON e.order_id=o.id JOIN be_users u ON u.id=o.user_id WHERE u.email=?",
      [address],
    );
    const resendResponse = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/v1/phase3/resend") &&
        r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Request delivery again", exact: true })
      .click();
    assert.equal((await resendResponse).status(), 200);
    await page
      .getByRole("status")
      .filter({
        hasText: "fresh account verification/setup instructions queued",
      })
      .waitFor();
    await page
      .getByRole("list", { name: "Email delivery status" })
      .getByText(/not external email|not sent externally/)
      .first()
      .waitFor();
    assert.deepEqual(
      await q(
        "SELECT o.id,o.status,e.id AS entitlement_id,e.expires_at FROM be_orders o JOIN be_entitlements e ON e.order_id=o.id JOIN be_users u ON u.id=o.user_id WHERE u.email=?",
        [address],
      ),
      financialBefore,
    );
    await responsive(page, "confirmation");
    await screenshot(page, "04-confirmation");
    await page.setViewportSize({ width: 390, height: 844 });
    await screenshot(page, "04-confirmation-mobile");
    await page.setViewportSize({ width: 1280, height: 950 });
    assert.equal(
      Number(
        (
          await q(
            "SELECT COUNT(*) AS n FROM be_entitlements e JOIN be_users u ON u.id=e.user_id WHERE u.email=?",
            [address],
          )
        )[0]!["n"],
      ),
      1,
    );
    let captured = await capture();
    step = "email verification without authentication";
    await page.goto(config.origin + "/purchase/verify#token=" + captured.token);
    await responsive(page, "verification");
    await page
      .getByRole("button", { name: "Verify email", exact: true })
      .click();
    await page
      .getByRole("heading", { name: "Email verified", exact: true })
      .waitFor();
    assert.ok(!page.url().includes(captured.token));
    const anonymous = await page.evaluate(
      async () => (await (await fetch("/api/v1/auth/session")).json()).stage,
    );
    assert.equal(anonymous, "anonymous");
    const popup = context!.waitForEvent("page");
    await page.getByRole("link", { name: /Open sign-in in a new tab/ }).click();
    page = await popup;
    await page.addInitScript("globalThis.__name=(fn)=>fn;");
    step = "restricted setup login";
    await page
      .getByLabel("Email or Business Login ID", { exact: true })
      .fill(address);
    await page
      .getByLabel("Password", { exact: true })
      .fill(captured.credential);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/onboarding");
    await page
      .getByRole("heading", {
        name: "Make space for your business.",
        exact: true,
      })
      .waitFor();
    assert.equal((await post(page, "/auth/mfa/enroll", {})).status, 403);
    assert.equal((await post(page, "/phase3/complete", {})).status, 403);
    assert.equal(
      (
        await page.request.get(
          config.origin + "/api/v1/administration/products/overview",
        )
      ).status(),
      403,
    );
    assert.equal(
      (await post(page, "/phase3/draft", { user_id: "1", name: "Forgery" }))
        .status,
      403,
    );
    step = "close browser and resume with a reissued one-time credential";
    const previousCredential = captured.credential;
    // Advance only this isolated fixture beyond the resend cooldown before a later setup-resume request.
    await c.execute(
      "UPDATE be_onboarding_reissue_limits SET issued_at=issued_at-61 WHERE user_id=?",
      [captured.user],
    );
    await context!.close();
    page = await newPage();
    await page.goto(config.origin + "/purchase/continue");
    await responsive(page, "continuation");
    await page.getByLabel("Personal purchase email").fill(address);
    await page.getByRole("button", { name: "Request Password" }).click();
    await page.getByRole("status").waitFor();
    captured = await capture();
    assert.ok(captured.credential !== previousCredential);
    await page.goto(config.origin + "/login");
    await page
      .getByLabel("Email or Business Login ID", { exact: true })
      .fill(address);
    await page
      .getByLabel("Password", { exact: true })
      .fill(captured.credential);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/onboarding");
    assert.equal(
      await page.getByLabel("Business name", { exact: true }).count(),
      0,
    );
    await page.getByLabel("Permanent password", { exact: true }).fill(password);
    await page
      .getByLabel("Confirm permanent password", { exact: true })
      .fill(password);
    const eyes = page.getByRole("button", {
      name: "Show password",
      exact: true,
    });
    assert.equal(await eyes.count(), 2);
    await eyes.first().click();
    assert.equal(
      await page
        .getByLabel("Permanent password", { exact: true })
        .getAttribute("type"),
      "text",
    );
    assert.equal(
      await page
        .getByLabel("Confirm permanent password", { exact: true })
        .getAttribute("type"),
      "password",
    );
    await page
      .getByRole("button", { name: "Hide password", exact: true })
      .click();
    await page
      .getByRole("button", { name: "Save password & continue", exact: true })
      .click();
    await page.waitForURL("**/security/verify");
    step = "return with permanent password and mandatory MFA";
    await context!.close();
    page = await newPage();
    await page.goto(config.origin + "/login");
    await page
      .getByLabel("Email or Business Login ID", { exact: true })
      .fill(address);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/security/verify");
    const enrollmentResponse = page.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/v1/auth/mfa/enroll" &&
        r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Set up authenticator", exact: true })
      .click();
    const enrollment = await (await enrollmentResponse).json();
    const secret = String(enrollment.manualKey);
    secrets.add(secret);
    assert.ok(secret.length > 10);
    const otp = await generate({ secret });
    secrets.add(otp);
    await page.getByLabel("Authenticator code", { exact: true }).fill(otp);
    await page
      .getByRole("button", { name: "Verify second factor", exact: true })
      .click();
    await page
      .getByRole("button", { name: "I have saved my codes", exact: true })
      .waitFor();
    await page
      .getByRole("button", { name: "I have saved my codes", exact: true })
      .click();
    await page.waitForURL("**/onboarding");
    step = "business draft and private logo";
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
      .fill("Development Travel Studio");
    await page
      .getByLabel("Business address", { exact: true })
      .fill("Private isolated business address");
    await page
      .getByLabel("Business contact email", { exact: true })
      .fill("business-contact@example.invalid");
    await page.getByLabel("Business Phone", { exact: true }).fill("9841234568");
    await page
      .getByRole("button", { name: "Save business details", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "business details are saved" })
      .waitFor();
    const png = new PNG({ width: 32, height: 32 });
    png.data.fill(255);
    await page
      .getByLabel("Business logo (optional)", { exact: true })
      .setInputFiles({
        name: "logo.png",
        mimeType: "image/png",
        buffer: PNG.sync.write(png),
      });
    await page.getByAltText("Your business logo preview").waitFor();
    await responsive(page, "business setup");
    await screenshot(page, "05-setup");
    await page.reload();
    await page.getByLabel("Business name", { exact: true }).waitFor();
    assert.equal(
      await page.getByLabel("Business name", { exact: true }).inputValue(),
      "Development Travel Studio",
    );
    step = "atomic completion and Main Owner dashboard";
    await page
      .getByRole("button", { name: "Create business workspace", exact: true })
      .click();
    await page.waitForURL("**/business");
    await page
      .getByRole("heading", { name: "Bookshop overview", exact: true })
      .waitFor();
    await responsive(page, "owner overview");
    await screenshot(page, "06-business-overview");
    const result = await page.evaluate(async () =>
      (await fetch("/api/v1/phase3/dashboard")).json(),
    );
    assert.equal(result.personalEmail, address);
    assert.equal(
      result.business.contact_email,
      "business-contact@example.invalid",
    );
    assert.equal(result.modulesAvailable, false);
    assert.equal(result.purchases.length, 1);
    assert.equal((await post(page, "/phase3/complete", {})).status, 200);
    const denied = await page.request.get(
      config.origin + "/api/v1/products/task-manager",
    );
    assert.equal(denied.status(), 503);
    const [membership] = await q(
      "SELECT COUNT(*) AS n FROM be_memberships WHERE user_id=? AND role='main_owner'",
      [captured.user],
    );
    assert.equal(Number(membership!["n"]), 1);
    assert.deepEqual([...badAssets], []);
    step = "logout and stale session denial";
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/login");
    assert.equal(
      (
        await page.request.get(config.origin + "/api/v1/phase3/dashboard")
      ).status(),
      401,
    );
    step =
      "permanent password and existing MFA after browser/application/database restart";
    const [persisted] = await q(
      "SELECT password_hash FROM be_users WHERE id=?",
      [captured.user],
    );
    await context!.close();
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
    child = spawn(process.execPath, [".output/server/index.mjs"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.on("data", (b) => (output += String(b)));
    child.stderr.on("data", (b) => (output += String(b)));
    for (let attempt = 0; attempt < 100; attempt++) {
      try {
        if ((await fetch(config.origin + "/api/v1/auth/session")).ok) break;
      } catch {
        /* listener starting */
      }
      await new Promise((resolve) => setTimeout(resolve, 100));
    }
    const reconnected = database(config),
      fresh = await reconnected.connection();
    try {
      const [stored] = await fresh.execute<RowDataPacket[]>(
        "SELECT password_hash FROM be_users WHERE id=?",
        [captured.user],
      );
      assert.equal(stored[0]?.["password_hash"], persisted?.["password_hash"]);
    } finally {
      fresh.release();
      await reconnected.close();
    }
    page = await newPage();
    await page.goto(config.origin + "/login");
    await page
      .getByLabel("Email or Business Login ID", { exact: true })
      .fill(address);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/security/verify");
    const [lastFactor] = await q(
      "SELECT last_step FROM be_mfa WHERE user_id=?",
      [captured.user],
    );
    while (Math.floor(Date.now() / 30000) <= Number(lastFactor?.["last_step"]))
      await new Promise((resolve) => setTimeout(resolve, 200));
    const nextCode = await generate({ secret });
    secrets.add(nextCode);
    await page.getByLabel("Authenticator code", { exact: true }).fill(nextCode);
    await page
      .getByRole("button", { name: "Verify second factor", exact: true })
      .click();
    await page.waitForURL("**/business");
    await page
      .getByRole("heading", { name: "Bookshop overview", exact: true })
      .waitFor();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/login");
    console.log(
      "PASS: isolated subscriber permanent password persisted after business completion, logout, browser closure, artifact restart and database reconnection; existing MFA challenge restored the same business dashboard.",
    );
    console.log(
      "PASS: Node 22 artifact complete real-DB purchase/verification/restricted-login/reissue/permanent-password/MFA/business/dashboard/logout journey; CTA preselection, country/dial keyboard selection, saved draft, interrupted-payment replay and authority denials; all eight requested widths and eight sanitized screenshots. No SMTP used.",
    );
  } catch (error) {
    if (diagnosticsPage && !diagnosticsPage.isClosed()) {
      const controls = await diagnosticsPage
        .locator("input")
        .evaluateAll((elements) =>
          elements.slice(0, 20).map((element) => ({
            role: element.getAttribute("role"),
            label: element.getAttribute("aria-label"),
            placeholder: element.getAttribute("placeholder"),
          })),
        );
      console.error("Sanitized form controls: " + JSON.stringify(controls));
    }
    throw error;
  } finally {
    await context?.close();
    await browser.close();
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
    c.release();
    await db.close();
  }
}
main().catch((error) => {
  let message = error instanceof Error ? error.message : "Test failed";
  for (const secret of secrets)
    message = message.replaceAll(secret, "[REDACTED]");
  message = message.replace(/token=[^\s"']+/g, "token=[REDACTED]");
  console.error(`Phase 3 browser failure at ${step}: ${message}`);
  process.exitCode = 1;
});
