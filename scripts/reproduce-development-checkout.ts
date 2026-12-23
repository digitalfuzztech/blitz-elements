import { chromium } from "playwright";
import { mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";

// Only the known, fail-closed Phase 3 gate is requested. Session, login and
// recovery calls are blocked because they would write to the primary database.
const origin = "http://localhost:3001";
const browser = await chromium.launch({ headless: true });
try {
  const context = await browser.newContext();
  const page = await context.newPage();
  await page.route("**/*", (route) => {
    const url = new URL(route.request().url());
    if (url.origin !== origin) return route.abort();
    if (
      url.pathname.startsWith("/api/") &&
      url.pathname !== "/api/v1/phase3/plans"
    )
      return route.abort();
    return route.continue();
  });
  await page.goto(origin + "/purchase");
  const alert = page.getByRole("alert").first();
  await alert.waitFor();
  const results = [];
  for (const [path, method] of [
    ["plans", "GET"],
    ["checkout", "POST"],
    ["payment", "POST"],
  ] as const) {
    const response = await context.request.fetch(
      origin + "/api/v1/phase3/" + path,
      { method, ...(method === "POST" ? { data: {} } : {}) },
    );
    const data = await response.json();
    results.push({
      url: "/api/v1/phase3/" + path,
      method,
      status: response.status(),
      code: data.error?.code,
      message: data.error?.message,
      cookiesIssued: !!response.headers()["set-cookie"],
    });
  }
  const report = {
    origin,
    checkoutAlert: await alert.textContent(),
    results,
    authenticationRequestsBlockedToAvoidPrimaryWrites: true,
  };
  const evidence = "docs/platform-foundation/phase-03/runtime-consolidation";
  mkdirSync(evidence, { recursive: true });
  await page.screenshot({
    path: join(evidence, "ordinary-runtime-checkout-failure.png"),
    fullPage: false,
  });
  writeFileSync(
    join(evidence, "checkout-http-evidence.json"),
    JSON.stringify(report, null, 2) + "\n",
  );
  console.log(JSON.stringify(report, null, 2));
  await context.close();
} finally {
  await browser.close();
}
