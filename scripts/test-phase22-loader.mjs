import assert from "node:assert/strict";
import { chromium } from "playwright";
const b = await chromium.launch();
let checks = 0;
try {
  const c = await b.newContext();
  const p = await c.newPage();
  await p.goto("http://localhost:3002/");
  await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
  await p.evaluate(
    () =>
      (window.__phase22Loader = document.getElementById("blitz-app-loader")),
  );
  await p
    .getByRole("link", { name: "Explore products", exact: true })
    .first()
    .click();
  await p.waitForURL("**/products");
  assert.ok(
    await p.evaluate(
      () =>
        window.__phase22Loader ===
          document.getElementById("blitz-app-loader") &&
        window.__phase22Loader.dataset.ready === "true",
    ),
  );
  checks++;
  await p.reload();
  await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
  assert.ok(await p.evaluate(() => !window.__phase22Loader));
  checks++;
  await p.goto("http://localhost:3002/portfolio");
  await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
  checks++;
  console.log(
    `Passed ${checks} loader client-route persistence, reload and direct portfolio document-entry checks.`,
  );
} finally {
  await b.close();
}
