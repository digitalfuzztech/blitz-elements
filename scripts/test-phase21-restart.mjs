import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const users = JSON.parse(
  await readFile(join(root, "phase21-browser-accounts.json"), "utf8"),
);
const profile = join(root, "restart-profile-" + Date.now());
const origin = "http://localhost:3002";
let checks = 0;
let c = await chromium.launchPersistentContext(profile, { headless: true });
let p = await c.newPage();
const u = users.products_admin;
await p.goto(origin + "/login");
await p.getByLabel("Email or Business Login ID").fill(u.identifier);
await p.getByLabel("Password", { exact: true }).fill(u.password);
await p.getByLabel("Remember Me", { exact: true }).check();
await p.getByRole("button", { name: "Sign In", exact: true }).click();
await p.waitForURL("**/security/verify");
const code = execFileSync(
  "php",
  [
    "backend/tests/phase21-factor.php",
    "--isolated-data-approved",
    "products_admin",
  ],
  { encoding: "utf8" },
).trim();
await p.getByLabel("Authenticator code", { exact: true }).fill(code);
await p.getByLabel("Trust this device for 7 days").check();
await p.getByRole("button", { name: "Verify second factor" }).click();
await p.waitForURL("**/admin/products");
await c.close();
c = await chromium.launchPersistentContext(profile, { headless: true });
p = await c.newPage();
await p.goto(origin + "/login");
await p.waitForURL("**/admin/products");
checks++;
const response = await c.request.get(origin + "/api/v1/auth/session");
const state = await response.json();
assert.equal(state.stage, "active");
checks++;
assert.match(response.headers()["cache-control"], /no-store/);
checks++;
await c.request.post(origin + "/api/v1/auth/logout-forget", {
  headers: { Origin: origin, "X-CSRF-Token": state.csrfToken },
  data: {},
});
await p.goto(origin + "/login");
await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
checks++;
await p.getByLabel("Email or Business Login ID").fill(u.identifier);
await p.getByLabel("Password", { exact: true }).fill(u.password);
await p.getByRole("button", { name: "Sign In", exact: true }).click();
await p.waitForURL("**/security/verify");
checks++;
await c.close();
console.log(
  `Passed ${checks} browser process restart, persistent session and sign-out-and-forget checks.`,
);
