import assert from "node:assert/strict";
import { readFile, readdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const accounts = JSON.parse(
  await readFile(join(root, "phase2-browser-accounts.json"), "utf8"),
);
const u = accounts.products_admin;
const origin = "http://localhost:3002";
const b = await chromium.launch();
const ctx = await b.newContext();
const p = await ctx.newPage();
let checks = 0;
async function login() {
  await p.goto(origin + "/login");
  await p.getByLabel("Email or Business Login ID").fill(u.identifier);
  await p.getByLabel("Password", { exact: true }).fill(u.password);
  await p.getByRole("button", { name: "Sign In", exact: true }).click();
  await p.waitForURL("**/security/verify");
  await p
    .getByRole("button", { name: "Use a recovery code", exact: true })
    .click();
  await p
    .getByLabel("Recovery code", { exact: true })
    .fill(u.recoveryCodes.shift());
  await p.getByRole("button", { name: "Verify second factor" }).click();
  await p.waitForURL("**/admin/products");
  checks++;
}
try {
  await login();
  await p.goto(origin + "/account/security");
  await p.getByText("Active sessions", { exact: true }).waitFor();
  const confirm = p.locator("form").first();
  await confirm.getByLabel("Password", { exact: true }).fill(u.password);
  await confirm
    .getByLabel("Authenticator or recovery code")
    .fill(u.recoveryCodes.shift());
  await confirm
    .getByRole("button", { name: "Confirm identity", exact: true })
    .click();
  await p
    .getByRole("status")
    .filter({ hasText: "Identity confirmed" })
    .waitFor();
  checks++;
  const change = p.locator("form").nth(1);
  const next = u.password + "-browser";
  await change.getByLabel("Current password", { exact: true }).fill(u.password);
  await change.getByLabel("New password", { exact: true }).fill(next);
  await change.getByLabel("Confirm password", { exact: true }).fill(next);
  await change
    .getByRole("button", { name: "Change password", exact: true })
    .click();
  await p.getByRole("status").filter({ hasText: "Password changed" }).waitFor();
  u.password = next;
  checks++;
  await login();
  await ctx.request.post(origin + "/api/v1/auth/logout", {
    headers: {
      Origin: origin,
      "X-CSRF-Token": (
        await (await ctx.request.get(origin + "/api/v1/auth/session")).json()
      ).csrfToken,
    },
    data: {},
  });
  await p.goto(origin + "/forgot-password");
  await p.getByLabel("Email or Business Login ID").fill(u.identifier);
  await p.getByRole("button", { name: "Send recovery link" }).click();
  await p.getByRole("status").filter({ hasText: "If eligible" }).waitFor();
  let link;
  const dir = join(root, "phase2-test/mail");
  const matches = [];
  for (const f of await readdir(dir)) {
    const m = JSON.parse(await readFile(join(dir, f), "utf8"));
    if (
      m.to === u.identifier &&
      m.subject === "Blitz Elements account recovery"
    )
      matches.push(m.body);
  }
  link = matches.at(-1);
  assert.ok(link);
  checks++;
  await p.goto(link);
  const recovered = u.password + "-recovered";
  await p.getByLabel("New password", { exact: true }).fill(recovered);
  await p.getByLabel("Confirm password", { exact: true }).fill(recovered);
  await p.getByRole("button", { name: "Update password" }).click();
  await p.getByRole("status").filter({ hasText: "Password updated" }).waitFor();
  u.password = recovered;
  checks++;
  await login();
  await p.reload();
  await p.getByRole("heading", { name: "Overview", exact: true }).waitFor();
  checks++;
  console.log(
    `Passed ${checks} actual browser administrative password change/recovery/persistence groups. Owner initial passwords untouched.`,
  );
} catch (e) {
  console.error(
    "Administrative recovery browser failed after " +
      checks +
      " checks: " +
      e.name,
  );
  process.exitCode = 1;
} finally {
  await writeFile(
    join(root, "phase2-browser-accounts.json"),
    JSON.stringify(accounts, null, 2),
  );
  await b.close();
}
