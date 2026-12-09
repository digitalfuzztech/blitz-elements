import { chromium } from "playwright";
import fs from "node:fs/promises";
import assert from "node:assert/strict";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createStaticPreview } from "./preview-shared-hosting.mjs";
const output = await fs.mkdtemp(join(tmpdir(), "blitz-portfolio-"));
const server = createStaticPreview();
await new Promise((resolve) => server.listen(0, "127.0.0.1", resolve));
const origin = `http://127.0.0.1:${server.address().port}`;
let browser;
try {
  browser = await chromium.launch();
  const context = await browser.newContext({
    recordVideo: { dir: join(output, "recordings") },
  });
  await context.route("**/*", (r) =>
    new URL(r.request().url()).port === "3000" ? r.abort() : r.continue(),
  );
  const page = await context.newPage();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  const results = [];
  await page.goto(origin);
  await page.waitForTimeout(1200);
  await page
    .getByRole("link", { name: "Portfolio", exact: true })
    .first()
    .click();
  await page.waitForTimeout(1500);
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
    await page.setViewportSize({ width, height: 900 });
    await page.screenshot({
      path: join(output, `review1-${width}.png`),
    });
    results.push({
      width,
      ...(await page.evaluate(() => ({
        overflow: document.documentElement.scrollWidth > innerWidth,
        broken: [...document.images].filter(
          (i) => i.complete && !i.naturalWidth,
        ).length,
        hero: getComputedStyle(document.querySelector(".hero")).background,
        animation: getComputedStyle(document.querySelector(".hero-symbol img"))
          .animationName,
      }))),
    });
  }
  await page.setViewportSize({ width: 1440, height: 900 });
  const first = await page
    .locator(".hero-symbol img")
    .evaluate((e) => getComputedStyle(e).transform);
  await page.waitForTimeout(16500);
  results.push({
    continuous:
      first !==
      (await page
        .locator(".hero-symbol img")
        .evaluate((e) => getComputedStyle(e).transform)),
  });
  for (const slug of [
    "nepal-heaven",
    "easyev-nepal",
    "umanga-nepal",
    "gamepills",
    "aarogya",
    "flybidesh",
    "flash-flights",
    "dreamworld-tour",
  ]) {
    const response = await page.goto(origin + "/portfolio/projects/" + slug);
    await page.waitForTimeout(1000);
    await page.getByRole("button", { name: "Mobile", exact: true }).click();
    await page.getByRole("button", { name: "Expand screenshot" }).click();
    await page.waitForTimeout(200);
    const dialog = await page.locator("dialog").evaluate((d) => d.open);
    await page.keyboard.press("Escape");
    results.push({
      slug,
      status: response.status(),
      dialog,
      closed: await page.locator("dialog").evaluate((d) => !d.open),
    });
  }
  await page.goto(origin + "/portfolio");
  await page.emulateMedia({ reducedMotion: "reduce" });
  results.push({
    reduced: await page
      .locator(".hero-symbol img")
      .evaluate((e) => getComputedStyle(e).animationName),
  });
  await fs.writeFile(
    join(output, "checks.json"),
    JSON.stringify({ results, errors }, null, 2),
  );
  await context.close();
  assert.deepEqual(errors, [], "No browser page errors");
  for (const result of results) {
    if ("width" in result) {
      assert.equal(result.overflow, false, `Overflow at ${result.width}`);
      assert.equal(result.broken, 0, `Broken image at ${result.width}`);
    }
    if ("slug" in result) {
      assert.equal(result.status, 200, result.slug);
      assert.equal(result.dialog, true, result.slug);
      assert.equal(result.closed, true, result.slug);
    }
    if ("continuous" in result) assert.equal(result.continuous, true);
    if ("reduced" in result) assert.equal(result.reduced, "none");
  }
  console.log(
    `Portfolio browser checks passed. Temporary artifacts: ${output}`,
  );
} finally {
  await browser?.close();
  await new Promise((resolve) => server.close(resolve));
}
