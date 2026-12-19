import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const accounts = JSON.parse(
  await readFile(join(root, "phase21-browser-accounts.json"), "utf8"),
);
const b = await chromium.launch();
try {
  const c = await b.newContext();
  const p = await c.newPage();
  const origin = "http://localhost:3002";
  await p.goto(origin + "/login");
  await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  const current = (await c.cookies()).find((x) =>
    x.name.startsWith("blitz_dev_"),
  );
  assert.ok(current);
  await c.addCookies([
    {
      name: current.name,
      value: "stale-phase24-browser-profile",
      domain: "localhost",
      path: "/",
      httpOnly: true,
      sameSite: "Lax",
    },
  ]);
  let first = true;
  const statuses = [];
  p.on("response", (r) => {
    if (r.url().endsWith("/auth/login")) statuses.push(r.status());
  });
  await p.route("**/api/v1/auth/login", (r) => {
    const headers = r.request().headers();
    if (first) {
      first = false;
      headers["x-csrf-token"] = "expired-fixture-form";
    }
    return r.continue({ headers });
  });
  await p
    .getByLabel("Email or Business Login ID")
    .fill(accounts.internal_admin.identifier);
  await p
    .getByLabel("Password", { exact: true })
    .fill(accounts.internal_admin.password);
  await p.getByRole("button", { name: "Sign In", exact: true }).click();
  await p.waitForURL("**/security/verify");
  assert.deepEqual(statuses, [403, 200]);
  const s = await (await c.request.get(origin + "/api/v1/auth/session")).json();
  assert.equal(s.stage, "challenge");
  const denied = await c.request.get(
    origin + "/api/v1/administration/bootstrap",
  );
  assert.equal(denied.status(), 403);
  await c.close();
  console.log(
    "Passed real stale-browser-cookie recovery: one CSRF rejection, one bounded retry, password accepted, two-factor challenge retained and admin access denied.",
  );
} finally {
  await b.close();
}
