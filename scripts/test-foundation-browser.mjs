import assert from "node:assert/strict";
import { readFile, writeFile, mkdir, readdir } from "node:fs/promises";
import { join } from "node:path";
import { execSync, execFileSync } from "node:child_process";
import { chromium } from "playwright";
const privateRoot = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const accounts = JSON.parse(
  await readFile(join(privateRoot, "browser-accounts.json"), "utf8"),
);
const origin = "http://localhost:3001";
const php = execSync('php -r "echo PHP_BINARY;"', { encoding: "utf8" }).trim();
function otp(secret) {
  return execFileSync(
    php,
    [
      "-r",
      "require 'backend/bootstrap.php'; $v=json_decode(stream_get_contents(STDIN),true); echo OTPHP\\TOTP::createFromSecret($v['secret'])->now();",
    ],
    { input: JSON.stringify({ secret }), encoding: "utf8", windowsHide: true },
  ).trim();
}
const browser = await chromium.launch();
const screenshots = join(privateRoot, "screenshots");
await mkdir(screenshots, { recursive: true });
let checks = 0;
const errors = [];
async function screenshot(page, name) {
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.screenshot({
      path: join(screenshots, name + "-" + width + ".png"),
      fullPage: true,
      mask: [
        page.locator("input[type=password]"),
        page.locator("input[autocomplete=one-time-code]"),
        page.getByLabel("Manual setup key"),
        page.getByAltText("Private authenticator enrollment QR code"),
        page.getByRole("region", { name: "Recovery codes" }),
      ],
    });
  }
}
async function post(context, path, data) {
  const s = await (
    await context.request.get(origin + "/api/v1/auth/session")
  ).json();
  return context.request.post(origin + "/api/v1" + path, {
    headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
    data,
  });
}
try {
  for (const [role, account] of Object.entries(accounts)) {
    const context = await browser.newContext();
    const page = await context.newPage();
    page.on("pageerror", (e) => errors.push(e.message));
    await page.goto(
      origin + "/activate-account#token=" + account.activationToken,
    );
    await page.getByLabel("New password", { exact: true }).waitFor();
    if (!account.activated) {
      await screenshot(page, "activation-" + role);
      await page
        .getByLabel("New password", { exact: true })
        .fill(account.password);
      await page
        .getByLabel("Confirm password", { exact: true })
        .fill(account.password);
      const response = page.waitForResponse(
        (r) =>
          r.url().endsWith("/auth/activate") && r.request().method() === "POST",
      );
      await page
        .getByRole("button", { name: "Activate account", exact: true })
        .click();
      assert.equal((await response).status(), 200);
      account.activated = true;
      checks++;
    }
    await page.goto(origin + "/login");
    await page
      .getByLabel("Email or Business Login ID", { exact: true })
      .waitFor();
    await screenshot(page, "login-" + role);
    await page
      .getByLabel("Email or Business Login ID", { exact: true })
      .fill(account.identifier);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    const before = (await context.cookies()).find(
      (c) => c.name === "blitz_session",
    )?.value;
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/security/verify");
    assert.notEqual(
      (await context.cookies()).find((c) => c.name === "blitz_session")?.value,
      before,
    );
    checks++;
    assert.equal(
      (await context.request.get(origin + "/api/v1/account/context")).status(),
      403,
    );
    checks++;
    const status = await (
      await context.request.get(origin + "/api/v1/auth/session")
    ).json();
    let response;
    if (status.stage === "enroll") {
      const enroll = page.waitForResponse(
        (r) =>
          r.url().endsWith("/mfa/enroll") && r.request().method() === "POST",
      );
      await page.getByRole("button", { name: "Set up authenticator" }).click();
      const enrollment = await (await enroll).json();
      await page.getByLabel("Manual setup key").waitFor();
      await screenshot(page, "mfa-enrollment-" + role);
      await page
        .getByLabel("Authenticator or recovery code")
        .fill(otp(enrollment.manualKey));
      const verify = page
        .waitForResponse(
          (r) =>
            r.url().endsWith("/mfa/verify") && r.request().method() === "POST",
        )
        .then(async (r) => ({ status: r.status(), body: await r.json() }));
      await page.getByRole("button", { name: "Verify second factor" }).click();
      response = await verify;
    } else {
      await page
        .getByLabel("Authenticator or recovery code")
        .fill(account.recoveryCodes.shift());
      const verify = page
        .waitForResponse(
          (r) =>
            r.url().endsWith("/mfa/verify") && r.request().method() === "POST",
        )
        .then((r) => ({ status: r.status(), body: { recoveryCodes: [] } }));
      await page.getByRole("button", { name: "Verify second factor" }).click();
      response = await verify;
    }
    assert.equal(response.status, 200);
    const verified = response.body;
    checks++;
    if (verified.recoveryCodes.length) {
      account.recoveryCodes = verified.recoveryCodes;
      await page.getByRole("button", { name: "I have saved my codes" }).click();
    }
    await page.waitForURL("**/account/verify/" + role);
    await page.getByText("Role: " + role, { exact: true }).waitFor();
    await screenshot(page, "identity-" + role);
    const actual = await (
      await context.request.get(origin + "/api/v1/account/context")
    ).json();
    assert.equal(actual.role, role);
    assert.equal(actual.identifier, account.identifier);
    assert.equal(actual.mfaVerified, true);
    checks++;
    for (const other of Object.keys(accounts))
      if (other !== role) {
        assert.equal(
          (
            await context.request.get(
              origin + "/api/v1/account/verify/" + other,
            )
          ).status(),
          403,
        );
        checks++;
      }
    await page.reload();
    await page.getByText("Role: " + role, { exact: true }).waitFor();
    checks++;
    await page.getByRole("link", { name: "Security settings" }).click();
    await page
      .getByText("Verified contact: " + account.contactEmail, { exact: true })
      .waitFor();
    await screenshot(page, "security-" + role);
    const invalidCsrf = await context.request.post(
      origin + "/api/v1/account/sessions/revoke",
      { data: { sessionId: "others" } },
    );
    assert.equal(invalidCsrf.status(), 403);
    checks++;
    for (const path of [
      "/products/task-manager/businesses/1/tasks",
      "/orders",
      "/businesses",
      "/invitations/accept",
    ]) {
      assert.equal((await post(context, path, {})).status(), 503);
      checks++;
    }
    assert.equal((await post(context, "/auth/register", {})).status(), 403);
    checks++;
    assert.equal(
      (
        await post(context, "/auth/staff-login", {
          identifier: account.identifier,
          password: account.password,
          role: "products_admin",
        })
      ).status(),
      200,
    );
    assert.equal(
      (await context.request.get(origin + "/api/v1/account/context")).status(),
      403,
    );
    checks++;
    await page.goto(origin + "/security/verify");
    await page
      .getByLabel("Authenticator or recovery code")
      .fill(account.recoveryCodes.shift());
    await page.getByRole("button", { name: "Verify second factor" }).click();
    await page.waitForURL("**/account/verify/" + role);
    checks++;
    const other = await browser.newContext();
    assert.equal(
      (
        await post(other, "/auth/login", {
          identifier: account.identifier,
          password: account.password,
        })
      ).status(),
      200,
    );
    assert.equal(
      (
        await post(other, "/auth/mfa/verify", {
          code: account.recoveryCodes.shift(),
        })
      ).status(),
      200,
    );
    assert.equal(
      (
        await post(context, "/account/sessions/revoke", { sessionId: "others" })
      ).status(),
      200,
    );
    assert.equal(
      (await other.request.get(origin + "/api/v1/account/context")).status(),
      401,
    );
    await other.close();
    checks++;
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/login");
    assert.equal(
      (await context.request.get(origin + "/api/v1/account/context")).status(),
      401,
    );
    checks++;
    await context.close();
    await writeFile(
      join(privateRoot, "browser-accounts.json"),
      JSON.stringify(accounts, null, 2),
    );
  }
  // Recovery and security changes use the actual synthetic account and its real contact spool.
  {
    const account = accounts.staff;
    const context = await browser.newContext();
    const page = await context.newPage();
    await page.goto(origin + "/forgot-password");
    await page
      .getByLabel("Email or Business Login ID")
      .fill(account.identifier);
    await screenshot(page, "forgot-password");
    await page
      .getByRole("button", { name: "Send recovery link", exact: true })
      .click();
    await page.getByRole("status").filter({ hasText: "If eligible" }).waitFor();
    checks++;
    let recoveryUrl;
    const mailRoot = join(privateRoot, "dev/mail");
    for (const file of await readdir(mailRoot)) {
      const mail = JSON.parse(await readFile(join(mailRoot, file), "utf8"));
      if (
        mail.to === account.contactEmail &&
        mail.subject === "Blitz Elements account recovery"
      )
        recoveryUrl = mail.body;
    }
    assert.ok(recoveryUrl);
    assert.equal(new URL(recoveryUrl).search, "");
    checks++;
    await page.goto(recoveryUrl);
    await screenshot(page, "password-reset");
    const newPassword = account.password + "-recovered";
    await page.getByLabel("New password", { exact: true }).fill(newPassword);
    await page
      .getByLabel("Confirm password", { exact: true })
      .fill(newPassword);
    const reset = page.waitForResponse(
      (r) =>
        r.url().endsWith("/auth/reset-password") &&
        r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Update password", exact: true })
      .click();
    assert.equal((await reset).status(), 200);
    account.password = newPassword;
    checks++;
    await page.goto(origin + "/login");
    await page
      .getByLabel("Email or Business Login ID")
      .fill(account.identifier);
    await page.getByLabel("Password", { exact: true }).fill(account.password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
    await page.waitForURL("**/security/verify");
    await page
      .getByLabel("Authenticator or recovery code")
      .fill(account.recoveryCodes.shift());
    await screenshot(page, "mfa-challenge");
    await page.getByRole("button", { name: "Verify second factor" }).click();
    await page.waitForURL("**/account/verify/staff");
    checks++;
    await page.getByRole("link", { name: "Security settings" }).click();
    const confirm = page.locator("form").first();
    await confirm
      .getByLabel("Password", { exact: true })
      .fill(account.password);
    await confirm
      .getByLabel("Authenticator or recovery code")
      .fill(account.recoveryCodes.shift());
    await confirm
      .getByRole("button", { name: "Confirm identity", exact: true })
      .click();
    await page
      .getByRole("status")
      .filter({ hasText: "Identity confirmed" })
      .waitFor();
    checks++;
    const regen = page.waitForResponse(
      (r) =>
        r.url().endsWith("/account/recovery-codes") &&
        r.request().method() === "POST",
    );
    await page
      .getByRole("button", { name: "Regenerate recovery codes" })
      .click();
    const regenerated = await regen;
    assert.equal(regenerated.status(), 200);
    account.recoveryCodes = (await regenerated.json()).recoveryCodes;
    checks++;
    await screenshot(page, "recovery-codes-redacted");
    await page.getByRole("button", { name: "I have saved my codes" }).click();
    await page.getByRole("button", { name: "Sign out", exact: true }).click();
    await page.waitForURL("**/login");
    await context.close();
    await writeFile(
      join(privateRoot, "browser-accounts.json"),
      JSON.stringify(accounts, null, 2),
    );
  }
  assert.deepEqual(errors, []);
  checks++;
  console.log(
    `Passed ${checks} browser/HTTP assertions across all six roles with real PHP/MariaDB. Redacted desktop/mobile screenshots stored privately.`,
  );
} catch (e) {
  await writeFile(
    join(privateRoot, "browser-accounts.json"),
    JSON.stringify(accounts, null, 2),
  );
  console.error(
    "Foundation browser verification failed (" +
      e.name +
      " after " +
      checks +
      " checks" +
      "). Credentials and links are omitted.",
  );
  process.exitCode = 1;
} finally {
  await browser.close();
}
