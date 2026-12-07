import { chromium } from "playwright";
import fs from "node:fs/promises";
const browser = await chromium.launch();
const context = await browser.newContext({
  recordVideo: { dir: "docs/portfolio-integration/recordings" },
});
await context.route("**/*", (r) =>
  new URL(r.request().url()).port === "3000" ? r.abort() : r.continue(),
);
const page = await context.newPage();
const errors = [];
page.on("pageerror", (e) => errors.push(e.message));
const results = [];
await page.goto("http://localhost:8082");
await page.waitForTimeout(1200);
await page
  .getByRole("link", { name: "Portfolio", exact: true })
  .first()
  .click();
await page.waitForTimeout(1500);
for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
  await page.setViewportSize({ width, height: 900 });
  await page.screenshot({
    path: `docs/portfolio-integration/review1-${width}.png`,
  });
  results.push({
    width,
    ...(await page.evaluate(() => ({
      overflow: document.documentElement.scrollWidth > innerWidth,
      broken: [...document.images].filter((i) => i.complete && !i.naturalWidth)
        .length,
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
  const response = await page.goto(
    "http://localhost:8082/portfolio/projects/" + slug,
  );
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
await page.goto("http://localhost:8082/portfolio");
await page.emulateMedia({ reducedMotion: "reduce" });
results.push({
  reduced: await page
    .locator(".hero-symbol img")
    .evaluate((e) => getComputedStyle(e).animationName),
});
await fs.writeFile(
  "docs/portfolio-integration/checks.json",
  JSON.stringify({ results, errors }, null, 2),
);
await context.close();
await browser.close();
