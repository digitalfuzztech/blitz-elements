import assert from "node:assert/strict";
import { readFileSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { chromium, type Page, type BrowserContext } from "playwright";
import { generate } from "otplib";
import type { RowDataPacket } from "mysql2/promise";
import { testConfiguration } from "./migration-test-config.ts";
import { assertArtifactPort } from "./assert-artifact-port.ts";
import { database } from "../src/backend/database.ts";
import { randomHex, open } from "../src/backend/crypto.ts";
let stage = "initialization";
async function main() {
  const config = testConfiguration();
  assert.equal(config.database, "blitz_phase3_final_regression_test");
  await assertArtifactPort(config.origin);
  const profile = JSON.parse(
    readFileSync(process.env["BLITZ_TEST_CONFIG_FILE"]!, "utf8"),
  );
  assert.equal(profile.MAIL_TRANSPORT, "spool");
  Object.assign(process.env, profile);
  const root = join(process.env["LOCALAPPDATA"]!, "BlitzElements/phase3-final"),
    fixture = JSON.parse(
      readFileSync(join(root, "browser-fixtures.json"), "utf8"),
    );
  const db = database(config),
    c = await db.connection(),
    q = async (sql: string, args: (string | number)[] = []) =>
      (await c.execute<RowDataPacket[]>(sql, args))[0];
  await c.execute("DELETE FROM be_rate_limits");
  const env = {
    ...process.env,
    ...profile,
    HOST: "127.0.0.1",
    NITRO_HOST: "127.0.0.1",
    PORT: new URL(config.origin).port,
    NITRO_PORT: new URL(config.origin).port,
  };
  let child = spawn(process.execPath, [".output/server/index.mjs"], {
    env,
    stdio: ["ignore", "pipe", "pipe"],
  });
  child.stdout.resume();
  child.stderr.resume();
  const browser = await chromium.launch();
  let context: BrowserContext | undefined;
  const screenshots = join(
    process.cwd(),
    "docs/platform-foundation/phase-03/phase35-screenshots",
  );
  mkdirSync(screenshots, { recursive: true });
  async function ready() {
    for (let i = 0; i < 100; i++) {
      if (child.exitCode !== null) throw Error("Artifact exited");
      try {
        if ((await fetch(config.origin + "/api/v1/auth/session")).ok) return;
      } catch {
        /* Wait only for this owned artifact listener. */
      }
      await new Promise((r) => setTimeout(r, 150));
    }
    throw Error("Artifact unavailable");
  }
  async function page() {
    await context?.close();
    context = await browser.newContext();
    const p = await context.newPage();
    p.setDefaultTimeout(20000);
    await p.addInitScript("globalThis.__name=(fn)=>fn;");
    return p;
  }
  async function post(p: Page, path: string, data: Record<string, unknown>) {
    return p.evaluate(
      async ({ path, data }) => {
        const state = await (await fetch("/api/v1/auth/session")).json();
        const r = await fetch("/api/v1" + path, {
          method: "POST",
          headers: {
            "Content-Type": "application/json",
            "X-CSRF-Token": state.csrfToken,
          },
          body: JSON.stringify(data),
        });
        return { status: r.status, body: await r.json() };
      },
      { path, data },
    );
  }
  async function login(p: Page, email: string, password: string) {
    await p.goto(config.origin + "/login");
    await p
      .getByLabel("Email or Business Login ID", { exact: true })
      .fill(email);
    await p.getByLabel("Password", { exact: true }).fill(password);
    await p.getByRole("button", { name: "Sign In", exact: true }).click();
  }
  async function code(user: string, secret: string, future = false) {
    const [m] = await q("SELECT last_step FROM be_mfa WHERE user_id=?", [user]);
    while (
      Math.floor(Date.now() / 30000) + (future ? 1 : 0) <=
      Number(m?.["last_step"])
    )
      await new Promise((r) => setTimeout(r, 150));
    return generate({
      secret,
      epoch: (Math.floor(Date.now() / 30000) + (future ? 1 : 0)) * 30,
    });
  }
  async function factor(p: Page, user: string, secret: string) {
    await p
      .getByLabel("Authenticator code", { exact: true })
      .fill(await code(user, secret));
    await p
      .getByRole("button", { name: "Verify second factor", exact: true })
      .click();
  }
  async function sensitive(p: Page) {
    const r = await post(p, "/account/reauthenticate", {
      password: fixture.admin.password,
      code: await code(fixture.admin.id, fixture.admin.secret, true),
    });
    assert.equal(r.status, 200);
    await p.reload();
  }
  async function shots(p: Page, name: string) {
    for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await p.setViewportSize({ width, height: 950 });
      await p.waitForTimeout(70);
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "Horizontal overflow",
      );
      if (width === 390 || width === 1440)
        await p.screenshot({
          path: join(screenshots, `${name}-${width}.png`),
          fullPage: true,
        });
    }
    await p.emulateMedia({ reducedMotion: "reduce" });
    assert.ok(await p.getByRole("heading").first().isVisible());
    await p.emulateMedia({ reducedMotion: "no-preference" });
  }
  try {
    await ready();
    let p = await page();
    stage = "retired standalone identity cannot regain a login session";
    await p.goto(config.origin + "/login");
    const legacy = await post(p, "/auth/login", {
      identifier: "deleted-fixture@example.invalid",
      password: "Invalid-fixture-password!123",
    });
    assert.equal(legacy.status, 401);
    assert.equal(
      (
        await (
          await p.request.get(config.origin + "/api/v1/auth/session")
        ).json()
      ).stage,
      "anonymous",
    );
    for (const path of ["/testing/overview", "/testing/workspace"]) {
      assert.equal(
        (await p.request.get(config.origin + "/api/v1" + path)).status(),
        404,
      );
    }
    stage = "public purchase actions and checkout back navigation";
    await p.goto(config.origin + "/");
    await p.locator('a[href*="/purchase?product="]').first().waitFor();
    assert.ok(await p.locator('a[href*="/purchase?product="]').count());
    await p.goto(config.origin + "/products/whatsapp-automation");
    await p
      .locator('a[href*="/purchase?product=whatsapp-ai-chatbot"]')
      .first()
      .waitFor();
    assert.ok(
      await p
        .locator('a[href*="/purchase?product=whatsapp-ai-chatbot"]')
        .count(),
    );
    await p
      .locator('a[href*="/purchase?product=whatsapp-ai-chatbot"]')
      .first()
      .click();
    await p
      .getByLabel("Full name", { exact: true })
      .fill("Checkout browser fixture");
    const checkoutEmail =
      "checkout-browser-" + randomHex(5) + "@example.invalid";
    await p.getByLabel("Personal email", { exact: true }).fill(checkoutEmail);
    await p
      .getByLabel("Billing address", { exact: true })
      .fill("Isolated billing address");
    await p.getByLabel("Phone", { exact: true }).fill("9841234567");
    await p.locator('input[name="terms"]').check();
    await p.getByRole("button", { name: "Back to plans", exact: true }).click();
    await p
      .getByRole("button", { name: "Choose Task Manager", exact: true })
      .click();
    assert.equal(
      await p.getByLabel("Personal email", { exact: true }).inputValue(),
      checkoutEmail,
    );
    assert.equal(
      await p.getByLabel("Phone", { exact: true }).inputValue(),
      "9841234567",
    );
    await p
      .getByRole("button", { name: "Continue to payment", exact: true })
      .click();
    await p
      .getByRole("heading", { name: "Complete your checkout", exact: true })
      .waitFor();
    await shots(p, "checkout-payment");
    await p
      .getByRole("button", { name: "Back to details", exact: true })
      .click();
    await p.getByLabel("Full name", { exact: true }).waitFor();
    assert.equal(
      await p.getByLabel("Full name", { exact: true }).inputValue(),
      "Checkout browser fixture",
    );
    assert.ok(await p.locator('input[name="terms"]').isChecked());
    await p
      .getByLabel("Full name", { exact: true })
      .fill("Corrected checkout fixture");
    await p
      .getByRole("button", { name: "Continue to payment", exact: true })
      .click();
    await p
      .getByRole("button", {
        name: "Complete checkout — no charge",
        exact: true,
      })
      .click();
    await p
      .getByRole("heading", { name: "Your order is complete", exact: true })
      .waitFor();
    assert.equal(
      await p
        .getByRole("button", { name: "Back to details", exact: true })
        .count(),
      0,
    );
    await p.goBack();
    await p
      .getByRole("heading", { name: "Your order is complete", exact: true })
      .waitFor();
    stage = "Products Admin product-testing panel and explicit assurance";
    p = await page();
    await login(p, fixture.admin.email, fixture.admin.password);
    await p.waitForURL("**/security/verify");
    await factor(p, fixture.admin.id, fixture.admin.secret);
    await p.waitForURL("**/admin/products**");
    assert.equal(
      (
        await p.request.get(config.origin + "/api/v1/administration/testers")
      ).status(),
      404,
    );
    await p.getByRole("link", { name: "Product Testing", exact: true }).click();
    await p
      .getByRole("heading", { name: "Product Testing", exact: true })
      .last()
      .waitFor();
    assert.equal(
      (
        await p.request.get(config.origin + "/api/v1/workspace/overview")
      ).status(),
      403,
    );
    const denied = await post(p, "/administration/testing", {
      action: "create",
      requestKey: randomHex(16),
      metadata: {
        name: "Unauthorized fixture",
        industry: "travel",
        country: "NP",
        phoneCountry: "NP",
        phone: "",
        email: "",
        address: "",
      },
    });
    assert.equal(denied.status, 403);
    await sensitive(p);
    await p
      .getByRole("button", { name: "Add Test Business", exact: true })
      .click();
    const businessName = "Browser isolated testing " + randomHex(3);
    await p.getByLabel("Business name", { exact: true }).fill(businessName);
    await p
      .getByRole("button", { name: "Save testing business", exact: true })
      .click();
    const card = p.locator("article").filter({
      has: p.getByRole("heading", { name: businessName, exact: true }),
    });
    await card
      .getByRole("button", { name: "Current workspace", exact: true })
      .waitFor();
    await card.getByRole("button", { name: "Edit", exact: true }).click();
    await p
      .getByRole("combobox", { name: "Business type", exact: true })
      .click();
    await p
      .getByRole("option", { name: "Retail and eCommerce", exact: true })
      .click();
    await p
      .getByRole("button", { name: "Save testing business", exact: true })
      .click();
    await p
      .getByRole("heading", {
        name: "Retail and eCommerce overview",
        exact: true,
      })
      .waitFor();
    await shots(p, "products-admin-testing");
    await p.reload();
    await p
      .getByRole("heading", {
        name: "Retail and eCommerce overview",
        exact: true,
      })
      .waitFor();
    stage = "Add Customer invitation with deliberately selected future access";
    await p.getByRole("link", { name: "Customers", exact: true }).click();
    await p.getByRole("link", { name: "Add Customer", exact: true }).click();
    await p
      .getByRole("heading", { name: "Add Customer", exact: true })
      .last()
      .waitFor();
    const invitedEmail = "admin-invited-" + randomHex(5) + "@example.invalid";
    await p
      .getByLabel("Account holder full name", { exact: true })
      .fill("Invited browser fixture");
    await p
      .getByLabel("Registration email", { exact: true })
      .fill(invitedEmail);
    await p
      .getByLabel("Intended business name (optional)", { exact: true })
      .fill("Invited business fixture");
    await p
      .getByRole("combobox", {
        name: "Complimentary access scope",
        exact: true,
      })
      .selectOption("future");
    await p
      .getByLabel("Reason / authorization reference", { exact: true })
      .fill("Explicit isolated browser complimentary authorization");
    await p
      .getByRole("button", {
        name: "Create Customer and Send Invitation",
        exact: true,
      })
      .click();
    await p
      .getByText(
        "Customer invitation or access notification queued. Delivery status is tracked separately.",
        { exact: true },
      )
      .waitFor();
    await shots(p, "add-customer");
    const [invited] = await q(
      "SELECT u.id,q.payload_cipher FROM be_users u JOIN be_purchase_onboarding po ON po.user_id=u.id JOIN be_security_outbox q ON q.id=po.outbox_id WHERE u.email=?",
      [invitedEmail],
    );
    assert.ok(invited);
    const payload = JSON.parse(
        await open(
          String(invited["payload_cipher"]),
          profile.MFA_ENCRYPTION_KEY,
        ),
      ),
      temporary = /Temporary Password: ([^\n]+)/.exec(payload.body)?.[1],
      token = /#token=([a-f0-9]{64})/.exec(payload.body)?.[1];
    assert.ok(temporary && token);
    stage =
      "normal complimentary verification, permanent password and mandatory MFA";
    p = await page();
    await p.goto(config.origin + "/purchase/verify#token=" + token);
    await p.getByRole("button", { name: "Verify email", exact: true }).click();
    await p
      .getByRole("heading", { name: "Email verified", exact: true })
      .waitFor();
    await login(p, invitedEmail, temporary);
    await p.waitForURL("**/onboarding");
    const permanent = "New-Complimentary-" + randomHex(8) + "!";
    await p.getByLabel("Permanent password", { exact: true }).fill(permanent);
    await p
      .getByLabel("Confirm permanent password", { exact: true })
      .fill(permanent);
    await p
      .getByRole("button", { name: "Save password & continue", exact: true })
      .click();
    await p.waitForURL("**/security/verify");
    const enrollResponse = p.waitForResponse(
      (r) =>
        new URL(r.url()).pathname === "/api/v1/auth/mfa/enroll" &&
        r.request().method() === "POST",
    );
    void enrollResponse.catch(() => {});
    await p
      .getByRole("button", { name: "Set up authenticator", exact: true })
      .click();
    const enrollment = await (await enrollResponse).json();
    assert.ok(enrollment.manualKey);
    await factor(p, String(invited["id"]), String(enrollment.manualKey));
    await p
      .getByRole("button", { name: "I have saved my codes", exact: true })
      .click();
    await p.waitForURL("**/onboarding");
    stage = "ordinary business onboarding and nonfinancial customer dashboard";
    await p
      .getByRole("combobox", { name: "Business type", exact: true })
      .click();
    await p
      .getByRole("option", { name: "Travel and Tours", exact: true })
      .click();
    await p
      .getByLabel("Business name", { exact: true })
      .fill("Complimentary browser workspace");
    await p
      .getByLabel("Business address", { exact: true })
      .fill("Isolated business address");
    await p
      .getByLabel("Business contact email", { exact: true })
      .fill("business-" + randomHex(4) + "@example.invalid");
    await p.getByLabel("Business Phone", { exact: true }).fill("9841234567");
    await p
      .getByRole("button", { name: "Save business details", exact: true })
      .click();
    await p
      .getByRole("status")
      .filter({ hasText: "Your business details are saved." })
      .waitFor();
    await p.reload();
    await p.getByLabel("Business name", { exact: true }).waitFor();
    await p
      .getByRole("button", { name: "Create business workspace", exact: true })
      .click();
    await p.waitForURL("**/business");
    await p
      .getByRole("heading", { name: "Travel and Tours overview", exact: true })
      .waitFor();
    assert.ok(
      await p.getByText("Complimentary access", { exact: true }).count(),
    );
    await shots(p, "complimentary-customer");
    assert.equal(
      Number(
        (
          await q("SELECT COUNT(*) AS n FROM be_orders WHERE user_id=?", [
            String(invited["id"]),
          ])
        )[0]?.["n"],
      ),
      0,
    );
    assert.equal(
      (
        await p.request.get(config.origin + "/api/v1/administration/testing")
      ).status(),
      403,
    );
    await p.getByRole("button", { name: "Sign out", exact: true }).click();
    await context!.close();
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
    child = spawn(process.execPath, [".output/server/index.mjs"], {
      env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    child.stdout.resume();
    child.stderr.resume();
    await ready();
    stage = "customer permanent password/MFA after artifact restart";
    p = await page();
    await login(p, invitedEmail, permanent);
    await p.waitForURL("**/security/verify");
    await factor(p, String(invited["id"]), String(enrollment.manualKey));
    await p.waitForURL("**/business");
    await p
      .getByRole("heading", { name: "Travel and Tours overview", exact: true })
      .waitFor();
    const result = {
      passed: true,
      node: process.version,
      database: config.database,
      widths: [360, 390, 430, 768, 1024, 1280, 1440, 1920],
      smtp: false,
      createdUtc: new Date().toISOString(),
    };
    writeFileSync(
      join(root, "browser-result.json"),
      JSON.stringify(result, null, 2),
      { mode: 0o600 },
    );
    console.log(
      "PASS: Phase 3.5 Node artifact checkout/back navigation, Products Admin testing, Add Customer, normal complimentary email/password/MFA/business journey, persistent login after restart, tenant/role denials and eight responsive widths. Private capture only.",
    );
  } finally {
    await context?.close();
    await browser.close();
    child.kill();
    if (child.exitCode === null) await once(child, "exit");
    c.release();
    await db.close();
  }
}
main().catch((e) => {
  console.error(
    "Phase 3.5 browser failed at " +
      stage +
      "; sensitive details suppressed. " +
      (e instanceof Error
        ? (e.stack?.match(/test-phase35-browser\.ts:\d+:\d+/)?.[0] ?? e.name)
        : "Unknown"),
  );
  process.exitCode = 1;
});
