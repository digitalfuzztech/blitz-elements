import assert from "node:assert/strict";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const users = JSON.parse(
  await readFile(join(root, "phase21-browser-accounts.json"), "utf8"),
);
const images = join(root, "phase21-screenshots");
await mkdir(images, { recursive: true });
const origin = "http://localhost:3002";
let n = 0;
const b = await chromium.launch();
function check(value, label) {
  assert.ok(value, label);
  n++;
}
async function state(c) {
  const r = await c.request.get(origin + "/api/v1/auth/session");
  check(
    /no-store/.test(r.headers()["cache-control"] ?? ""),
    "Private session no-store",
  );
  return r.json();
}
async function post(c, path, data) {
  const s = await state(c);
  return c.request.post(origin + "/api/v1" + path, {
    headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
    data,
  });
}
async function shot(p, name) {
  if (name.startsWith("login-"))
    await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  if (name.startsWith("forgot-"))
    await p
      .getByRole("button", { name: "Send recovery link", exact: true })
      .waitFor();
  await p.screenshot({
    path: join(images, name + ".png"),
    fullPage: true,
    mask: [
      p.locator("input"),
      p.locator('img[alt="Private authenticator enrollment QR code"]'),
      p.locator('[aria-label="Manual setup key"]'),
      p.locator('[aria-label="Recovery codes"]'),
    ],
  });
}
function otp(secret) {
  return execFileSync(
    "php",
    [
      "-r",
      "require 'backend/bootstrap.php'; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();",
    ],
    { input: secret, encoding: "utf8" },
  ).trim();
}
async function credentials(p, u, remember = false) {
  await p.goto(origin + "/login");
  await p.getByLabel("Email or Business Login ID").fill(u.identifier);
  await p.getByLabel("Password", { exact: true }).fill(u.password);
  if (remember) await p.getByLabel("Remember Me", { exact: true }).check();
  await p.getByRole("button", { name: "Sign In", exact: true }).click();
}
try {
  const c = await b.newContext();
  const p = await c.newPage();
  await p.goto(origin + "/");
  await p.getByRole("link", { name: "Login", exact: true }).first().waitFor();
  check(true, "Anonymous Login");
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
    await p.setViewportSize({ width, height: 900 });
    await p.goto(origin + "/login");
    await p.getByRole("heading", { name: "Welcome back" }).waitFor();
    check(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Login no overflow",
    );
    if (width === 1440 || width === 390) await shot(p, "login-" + width);
    await p.goto(origin + "/forgot-password");
    await p.getByRole("heading", { name: "Forgot your password?" }).waitFor();
    check(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ),
      "Recovery no overflow",
    );
    if (width === 1440 || width === 390) await shot(p, "forgot-" + width);
  }
  await p
    .getByLabel("Email or Business Login ID")
    .fill("unknown@example.invalid");
  await p.getByRole("button", { name: "Send recovery link" }).click();
  await p
    .getByText(/If an eligible account matches/)
    .last()
    .waitFor();
  await shot(p, "recovery-confirmation");
  check(true, "Generic recovery");
  await p.goto(origin + "/reset-password");
  await shot(p, "reset-password");
  await c.close();
  for (const role of ["internal_admin", "products_admin"]) {
    const u = users[role];
    const ctx = await b.newContext();
    const page = await ctx.newPage();
    const dest =
      role === "internal_admin" ? "/admin/internal" : "/admin/products";
    await page.goto(origin + "/activate-account#token=" + u.token);
    await page.getByLabel("New password", { exact: true }).fill(u.password);
    await page.getByLabel("Confirm password", { exact: true }).fill(u.password);
    await page
      .getByRole("button", { name: "Activate account", exact: true })
      .click();
    await page.getByRole("status").waitFor();
    check(!page.url().includes("token="), "Activation token removed");
    await credentials(page, u, true);
    await page.waitForURL("**/security/verify");
    check(
      (
        await ctx.request.get(origin + "/api/v1/administration/bootstrap")
      ).status() === 403,
      "MFA incomplete denied",
    );
    await page.goto(origin + "/login");
    await page.waitForURL("**/security/verify");
    check(true, "Pending login resumes");
    await page.getByRole("button", { name: "Set up authenticator" }).click();
    await page
      .locator('img[alt="Private authenticator enrollment QR code"]')
      .waitFor();
    const enrollment = await (await post(ctx, "/auth/mfa/enroll", {})).json();
    check(
      enrollment.manualKey ===
        (await page.getByLabel("Manual setup key").textContent()),
      "Enrollment key stable",
    );
    await shot(page, "mfa-enrollment-" + role);
    await page
      .getByLabel("Authenticator code", { exact: true })
      .fill(otp(enrollment.manualKey));
    await page.getByLabel("Trust this device for 7 days").check();
    await page.getByRole("button", { name: "Verify second factor" }).click();
    await page
      .getByRole("heading", { name: "Save your recovery codes privately" })
      .waitFor();
    const codes = await page
      .locator('[aria-label="Recovery codes"] li')
      .allTextContents();
    await page.getByRole("button", { name: "I have saved my codes" }).click();
    await page.waitForURL("**" + dest);
    check(true, "MFA enrollment complete");
    let cookies = await ctx.cookies();
    check(
      cookies.some(
        (x) =>
          x.name.startsWith("blitz_dev_") &&
          x.httpOnly &&
          x.expires > Date.now() / 1000,
      ),
      "Remember persistent HttpOnly",
    );
    check(
      cookies.some(
        (x) =>
          x.name.startsWith("blitz_trust_") &&
          x.httpOnly &&
          x.path === "/api/v1",
      ),
      "Trust HttpOnly path",
    );
    const before = cookies.find((x) => x.name.startsWith("blitz_dev_")).value;
    await page.goto(origin + "/login");
    await page.waitForURL("**" + dest);
    check(
      (await ctx.cookies()).find((x) => x.name.startsWith("blitz_dev_"))
        .value === before,
      "Direct login does not rotate",
    );
    await page.goto(origin + "/");
    await page
      .getByRole("link", { name: "Dashboard", exact: true })
      .first()
      .waitFor();
    check(
      (await page
        .getByRole("link", { name: "Dashboard", exact: true })
        .first()
        .getAttribute("href")) === dest,
      "Correct public dashboard",
    );
    const tab = await ctx.newPage();
    await tab.goto(origin + "/");
    await tab
      .getByRole("link", { name: "Dashboard", exact: true })
      .first()
      .waitFor();
    await page.goto(origin + "/portfolio");
    await page
      .getByRole("link", { name: "Dashboard", exact: true })
      .first()
      .waitFor();
    check(true, "Portfolio retains session");
    await post(ctx, "/auth/logout", {});
    await page.evaluate(() => {
      window.dispatchEvent(new Event("blitz-session-changed"));
      const c = new BroadcastChannel("blitz-session-events");
      c.postMessage("session-changed");
      c.close();
    });
    await tab
      .getByRole("link", { name: "Login", exact: true })
      .first()
      .waitFor();
    check(true, "Cross-tab logout");
    await tab.close();
    await credentials(page, u);
    await page.waitForURL("**" + dest);
    const trustState = await state(ctx);
    check(
      trustState.context.assurance === "password+trusted_device" &&
        !trustState.context.mfaVerified,
      "Trusted assurance distinct",
    );
    check(
      (await post(ctx, "/account/recovery-codes", {})).status() === 403,
      "Trust does not satisfy fresh MFA",
    );
    check(
      (await ctx.cookies()).find((x) => x.name.startsWith("blitz_dev_"))
        .expires === -1,
      "Normal cookie nonpersistent",
    );
    await page.goto(origin + "/account/security");
    await page
      .getByRole("heading", { name: "Trusted Devices", exact: true })
      .waitFor();
    await shot(page, "trusted-devices-" + role);
    const security = await (
      await ctx.request.get(origin + "/api/v1/account/security")
    ).json();
    check(security.trustedDevices.length === 1, "Real device list");
    check(
      !JSON.stringify(security).includes("secret_hash"),
      "No credential hash",
    );
    const reauth = await post(ctx, "/account/reauthenticate", {
      password: u.password,
      code: codes.shift(),
    });
    check(reauth.status() === 200, "Fresh reauthentication");
    check(
      (
        await post(ctx, "/account/trusted-devices", {
          deviceId: security.trustedDevices[0].id,
          action: "remove",
        })
      ).status() === 200,
      "Device removal",
    );
    check(
      (await state(ctx)).stage === "active",
      "Removal does not destroy active session",
    );
    await post(ctx, "/auth/logout", {});
    await credentials(page, u);
    await page.waitForURL("**/security/verify");
    check(true, "Revoked trust requires MFA");
    await shot(page, "mfa-challenge-" + role);
    await page
      .getByRole("button", { name: "Use a recovery code", exact: true })
      .click();
    await page.getByLabel("Recovery code", { exact: true }).fill(codes.shift());
    await page.getByRole("button", { name: "Verify second factor" }).click();
    await page.waitForURL("**" + dest);
    check(true, "Recovery alternative works");
    const fresh = await b.newContext();
    check(
      (await state(fresh)).stage === "anonymous",
      "Fresh browser anonymous",
    );
    const other = await fresh.newPage();
    await credentials(other, u);
    await other.waitForURL("**/security/verify");
    check(true, "New browser requires MFA");
    await fresh.close();
    await ctx.close();
  }
  await writeFile(
    join(root, "phase21-browser-result.json"),
    JSON.stringify({ checks: n, screenshots: images }),
  );
  console.log(
    `Passed ${n} real Phase 2.1 browser assertions. Screenshots stored privately; no owner credentials or MFA changed.`,
  );
} finally {
  await b.close();
}
