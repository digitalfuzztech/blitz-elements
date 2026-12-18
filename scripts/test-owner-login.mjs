import { chromium } from "playwright";
import { execFileSync, execSync } from "node:child_process";
import { join } from "node:path";
import { writeFile, readFile, mkdir } from "node:fs/promises";
const php = execSync('php -r "echo PHP_BINARY;"', { encoding: "utf8" }).trim();
const origin = "http://localhost:3001";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const initial = JSON.parse(
  (
    await readFile(join(root, "owner-initial-credentials.json"), "utf8")
  ).replace(/^\uFEFF/, ""),
);
const browser = await chromium.launchPersistentContext(
  join(root, "owner-acceptance-profile"),
  { headless: true },
);
let count = 0;
async function post(path, data) {
  let s = await (
    await browser.request.get(origin + "/api/v1/auth/session")
  ).json();
  return browser.request.post(origin + "/api/v1" + path, {
    headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
    data,
  });
}
try {
  for (const [email, password, role] of [
    ["admin@blitzelement.com", initial.internal_admin, "internal_admin"],
    ["products@blitzelement.com", initial.products_admin, "products_admin"],
  ]) {
    const p = await browser.newPage();
    await p.goto(origin + "/login");
    await p.getByLabel("Email or Business Login ID").fill(email);
    await p.getByLabel("Password", { exact: true }).fill(password);
    const s = await (
      await browser.request.get(origin + "/api/v1/auth/session")
    ).json();
    await browser.request.get("http://localhost:3000/api/v1/auth/session");
    const probe = await browser.request.post(origin + "/api/v1/auth/login", {
      headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
      data: { identifier: email, password: "invalid-password" },
    });
    if (probe.status() !== 401) throw new Error("interleaving");
    count++;
    await p.getByRole("button", { name: "Sign In", exact: true }).click();
    await p.waitForURL("**/security/verify");
    count++;
    const enrollment = await post("/auth/mfa/enroll", {});
    if (enrollment.status() !== 200) throw new Error("enroll");
    const data = await enrollment.json();
    const code = execFileSync(
      php,
      [
        "-r",
        "require 'backend/bootstrap.php'; echo OTPHP\\TOTP::createFromSecret(trim(stream_get_contents(STDIN)))->now();",
      ],
      { input: data.manualKey, encoding: "utf8", windowsHide: true },
    ).trim();
    const verified = await post("/auth/mfa/verify", { code });
    if (verified.status() !== 200) throw new Error("verify");
    let v = await verified.json();
    count++;
    await p.goto(
      origin +
        (role === "internal_admin" ? "/admin/internal" : "/admin/products"),
    );
    await p.getByRole("heading", { name: "Overview", exact: true }).waitFor();
    await p.reload();
    await p.getByRole("heading", { name: "Overview", exact: true }).waitFor();
    await p
      .getByText(
        role === "internal_admin"
          ? "Your administrative identity"
          : "Launched Products",
        { exact: true },
      )
      .waitFor();
    const images = join(root, "phase2-screenshots");
    await mkdir(images, { recursive: true });
    for (const width of [1440, 390]) {
      await p.setViewportSize({ width, height: 1000 });
      await p.screenshot({
        path: join(images, "owner-" + role + "-" + width + ".png"),
        fullPage: true,
      });
    }
    await p.setViewportSize({ width: 1440, height: 1000 });
    count++;
    if ((await post("/auth/logout", {})).status() !== 200)
      throw new Error("logout");
    await p.goto(origin + "/login");
    await p.getByLabel("Email or Business Login ID").fill(email);
    await p.getByLabel("Password", { exact: true }).fill(password);
    await p.getByRole("button", { name: "Sign In", exact: true }).click();
    await p.waitForURL("**/security/verify");
    await p
      .getByLabel("Authenticator or recovery code")
      .fill(v.recoveryCodes[0]);
    await p.getByRole("button", { name: "Verify second factor" }).click();
    await p.waitForURL(
      role === "internal_admin" ? "**/admin/internal" : "**/admin/products",
    );
    count++;
    // Exercise authenticated self-reset so the owner can enroll their own authenticator first.
    if ((await post("/account/mfa/reset", {})).status() !== 200)
      throw new Error("reset MFA");
    count++;
    await p.close();
  }
  await writeFile(
    join(root, "owner-login-correction-result.json"),
    JSON.stringify({
      passed: count,
      database: "blitz-new-dev-testing",
      mailboxVerified: false,
      finalMfaState:
        "unenrolled after authenticated self-reset for owner enrollment",
    }),
  );
  console.log(
    `Passed ${count} seeded-admin persistent-browser acceptance groups; no CSRF refresh error; both accounts left for owner MFA enrollment.`,
  );
} catch (e) {
  console.error("Owner gate failed: " + e.name);
  process.exitCode = 1;
} finally {
  await browser.close();
}
