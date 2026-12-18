import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";

// Real local runtime acceptance. No route interception or mocked API responses.
const privateRoot = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/local-runtime",
);
const state = JSON.parse(
  (await readFile(join(privateRoot, "servers.json"), "utf8")).replace(
    /^\uFEFF/,
    "",
  ),
);
const credentials = JSON.parse(
  await readFile(join(privateRoot, "login-credentials.json"), "utf8"),
);
const origin = state.frontendUrl;
assert.match(origin, /^http:\/\/localhost:\d+$/);
const results = [];
const errors = [];
const failedRequests = [];
const productionApis = [];
const consoleErrors = [];
const browser = await chromium.launch();
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  page.on("pageerror", (e) => errors.push(e.message));
  page.on("console", (m) => {
    if (m.type() === "error") consoleErrors.push(m.text());
  });
  page.on("requestfailed", (r) =>
    failedRequests.push({
      path: new URL(r.url()).pathname,
      error: r.failure()?.errorText,
    }),
  );
  page.on("request", (r) => {
    const u = new URL(r.url());
    if (u.pathname.startsWith("/api/") && u.origin !== origin)
      productionApis.push(u.origin);
  });
  async function check(label, test) {
    await test();
    results.push({ label, passed: true });
  }
  async function fillLogin(account, password = account.password) {
    await page.getByLabel("Email address", { exact: true }).fill(account.email);
    await page.getByLabel("Password", { exact: true }).fill(password);
    await page.getByRole("button", { name: "Sign In", exact: true }).click();
  }
  await check("Public homepage", async () => {
    const response = await page.goto(origin);
    assert.equal(response.status(), 200);
    await page.locator("h1").first().waitFor();
  });
  await page.goto(origin + "/login");
  await page.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  const before = (await context.cookies()).find(
    (c) => c.name === "blitz_session",
  )?.value;
  await check("Incorrect credentials rejected by real PHP", async () => {
    const response = page.waitForResponse(
      (r) =>
        r.url().endsWith("/api/v1/auth/login") &&
        r.request().method() === "POST",
    );
    await fillLogin(credentials.customer, "incorrect-local-password");
    assert.equal((await response).status(), 401);
    await page
      .getByRole("status")
      .filter({ hasText: "Unable to sign in" })
      .waitFor();
  });
  await check("Real customer form login and portal redirect", async () => {
    await fillLogin(credentials.customer);
    await page.waitForURL(origin + "/portal");
    await page
      .getByText("Welcome, Local Development Customer.", { exact: true })
      .waitFor();
  });
  await check("Session cookie rotation and local flags", async () => {
    const cookie = (await context.cookies()).find(
      (c) => c.name === "blitz_session",
    );
    assert.ok(cookie);
    assert.notEqual(cookie.value, before);
    assert.equal(cookie.httpOnly, true);
    assert.equal(cookie.secure, false);
    assert.equal(cookie.sameSite, "Lax");
    assert.equal(cookie.domain, "localhost");
  });
  await check("Actual user, catalog, membership and entitlement", async () => {
    const session = await (
      await context.request.get(origin + "/api/v1/auth/session")
    ).json();
    assert.equal(session.user.email, credentials.customer.email);
    assert.equal(session.access.status, "authenticated");
    const portal = await (
      await context.request.get(origin + "/api/v1/portal")
    ).json();
    assert.equal(portal.products.length, 4);
    assert.equal(portal.plans.length, 0);
    assert.ok(
      portal.access.memberships.some(
        (m) => m.businessId === credentials.businessId && m.role === "owner",
      ),
    );
    assert.ok(
      portal.access.entitlements.some(
        (g) =>
          g.businessId === credentials.businessId &&
          g.productId === "task-manager" &&
          g.status === "active",
      ),
    );
    assert.equal(portal.products.filter((p) => p.operational).length, 1);
  });
  await check("Refresh persists login and account profile", async () => {
    await page.reload();
    await page
      .getByText("Welcome, Local Development Customer.", { exact: true })
      .waitFor();
    assert.equal(
      (
        await (
          await context.request.get(origin + "/api/v1/auth/session")
        ).json()
      ).user.email,
      credentials.customer.email,
    );
  });
  await check("Customer cannot access staff API", async () =>
    assert.equal(
      (await context.request.get(origin + "/api/v1/admin")).status(),
      403,
    ),
  );
  await check("CSRF and exact origin enforced", async () => {
    assert.equal(
      (
        await context.request.patch(origin + "/api/v1/account/profile", {
          headers: { Origin: origin },
          data: { name: "Must not save" },
        })
      ).status(),
      403,
    );
    const session = await (
      await context.request.get(origin + "/api/v1/auth/session")
    ).json();
    assert.equal(
      (
        await context.request.patch(origin + "/api/v1/account/profile", {
          headers: {
            Origin: "http://evil.invalid",
            "X-CSRF-Token": session.csrfToken,
          },
          data: { name: "Must not save" },
        })
      ).status(),
      403,
    );
  });
  await check("Protected Task Manager direct URL and backend", async () => {
    await page.goto(
      origin + "/app/task-manager?business=" + credentials.businessId,
    );
    await page.getByLabel("Business", { exact: true }).waitFor();
    const response = await context.request.get(
      origin +
        `/api/v1/products/task-manager/businesses/${credentials.businessId}/summary`,
    );
    assert.equal(response.status(), 200);
    assert.ok(Array.isArray((await response.json()).statuses));
  });
  await check("Unfinished product states stay unavailable", async () => {
    await page.goto(origin + "/portal");
    await page
      .getByText("Welcome, Local Development Customer.", { exact: true })
      .waitFor();
    await page
      .getByRole("heading", { name: "All In One", exact: true })
      .waitFor();
    assert.equal(
      await page
        .getByRole("button", { name: "Not yet available", exact: true })
        .count(),
      3,
    );
    assert.equal(
      (
        await context.request.get(
          origin +
            `/api/v1/products/whatsapp-ai-chatbot/businesses/${credentials.businessId}/dashboard`,
        )
      ).status(),
      403,
    );
  });
  await check("Real UI logout and anonymous protection", async () => {
    await page
      .getByRole("button", { name: "Open Blitz Elements account menu" })
      .click();
    await page.getByRole("menuitem", { name: "Sign out", exact: true }).click();
    await page.waitForURL(origin + "/login");
    assert.equal(
      (
        await (
          await context.request.get(origin + "/api/v1/auth/session")
        ).json()
      ).access.status,
      "anonymous",
    );
    assert.equal(
      (await context.request.get(origin + "/api/v1/portal")).status(),
      401,
    );
    try {
      await page.goto(origin + "/portal");
    } catch (error) {
      if (!error.message.includes("ERR_ABORTED")) throw error;
    }
    await page.waitForURL(origin + "/login");
  });
  await check("Real staff login and authorized admin", async () => {
    await page.getByLabel("Platform staff sign-in").check();
    await fillLogin(credentials.administrator);
    await page.waitForURL(origin + "/admin");
    await page
      .getByRole("heading", { name: "Security audit", exact: true })
      .waitFor();
    const response = await context.request.get(origin + "/api/v1/admin");
    assert.equal(response.status(), 200);
    assert.equal(
      (
        await (
          await context.request.get(origin + "/api/v1/auth/session")
        ).json()
      ).access.status,
      "platform-staff",
    );
  });
  assert.deepEqual(errors, []);
  assert.deepEqual(productionApis, []);
  await writeFile(
    join(privateRoot, "browser-verification.json"),
    JSON.stringify(
      { results, errors, failedRequests, productionApis, consoleErrors },
      null,
      2,
    ),
  );
  console.log(
    `Real browser authentication passed ${results.length} acceptance groups. Results: ${join(privateRoot, "browser-verification.json")}`,
  );
} finally {
  await browser.close();
}
