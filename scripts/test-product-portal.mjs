import assert from "node:assert/strict";
import { chromium } from "playwright";
import { mkdtemp, readFile, writeFile } from "node:fs/promises";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStaticPreview } from "./preview-shared-hosting.mjs";

// Browser-only API fixtures; never application data or production fallbacks.
const contract = JSON.parse(
  await readFile(
    new URL("../backend/resources/product-catalog.json", import.meta.url),
    "utf8",
  ),
);
const output = await mkdtemp(join(tmpdir(), "blitz-phase3-portal-"));
const server = createStaticPreview();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch();
  const page = await browser.newPage();
  const errors = [];
  page.on("pageerror", (error) => errors.push(error.message));
  const access = {
    status: "authenticated",
    userId: "browser-fixture",
    entitlements: [
      { productId: "task-manager", businessId: "42", status: "active" },
    ],
    memberships: [
      { productId: "task-manager", businessId: "42", role: "owner" },
    ],
    selectedBusinesses: { "task-manager": "42" },
  };
  const user = {
    id: "browser-fixture",
    name: "Isolated browser fixture",
    email: "browser@example.invalid",
  };
  const products = contract.products.map((p) => ({
    code: p.id,
    name: p.name,
    description: p.description,
    lifecycle: p.lifecycle,
    enabled: 1,
    operational: p.operational,
    purchasable: p.operational,
  }));
  await page.route("**/api/v1/**", (route) => {
    assert.equal(
      route.request().method(),
      "GET",
      "Browser smoke test must not mutate data",
    );
    const path = new URL(route.request().url()).pathname;
    const data = path.endsWith("/auth/session")
      ? { access, user, csrfToken: "isolated-csrf" }
      : path.endsWith("/portal")
        ? { access, user, products, plans: [], orders: [] }
        : {
            error: {
              code: "fixture_unavailable",
              message: "Not connected in browser test.",
            },
          };
    return route.fulfill({
      status:
        path.endsWith("/auth/session") || path.endsWith("/portal") ? 200 : 503,
      contentType: "application/json",
      body: JSON.stringify(data),
    });
  });
  for (const width of [1440, 390]) {
    await page.setViewportSize({ width, height: 1000 });
    await page.goto(origin + "/portal");
    await page
      .getByRole("heading", { name: "My Products", exact: true })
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
      await page.locator('a[href^="/app/task-manager?"]').count(),
      1,
    );
    assert.equal(
      await page
        .locator('a[href^="/app/ai-powered-crm"],a[href^="/app/all-in-one"]')
        .count(),
      0,
    );
    assert.equal(await page.getByRole("button", { name: /^Buy / }).count(), 0);
    assert.equal(
      await page.evaluate(
        () => document.documentElement.scrollWidth > innerWidth,
      ),
      false,
    );
    await page.screenshot({
      path: join(output, `portal-${width}.png`),
      fullPage: true,
    });
  }
  access.entitlements[0].status = "expired";
  await page.reload();
  await page.getByText("Expired subscription", { exact: true }).waitFor();
  products[1].lifecycle = "disabled";
  products[1].enabled = 0;
  await page.reload();
  await page.getByText("Disabled", { exact: true }).waitFor();
  assert.deepEqual(errors, []);
  await writeFile(
    join(output, "results.json"),
    JSON.stringify(
      {
        widths: [1440, 390],
        errors,
        states: ["active", "planned", "development", "expired", "disabled"],
      },
      null,
      2,
    ),
  );
  console.log(
    `Portal browser smoke checks passed with isolated API fixtures. Artifacts: ${output}`,
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
