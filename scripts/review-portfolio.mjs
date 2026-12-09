import { chromium } from "playwright";
import fs from "node:fs/promises";
const b = await chromium.launch();
const p = await b.newPage();
const results = [];
for (const width of [1440, 390]) {
  await p.setViewportSize({ width, height: 900 });
  await p.goto("http://localhost:8082/portfolio");
  await p.waitForTimeout(1500);
  await p
    .getByRole("button", { name: "Essential only" })
    .click()
    .catch(() => {});
  await p.screenshot({
    path: `docs/portfolio-integration/review2-${width}.png`,
    fullPage: true,
  });
  const a = await p
    .locator(".hero-symbol img")
    .evaluate((e) => getComputedStyle(e).transform);
  await p.waitForTimeout(16000);
  results.push({
    width,
    moving:
      a !==
      (await p
        .locator(".hero-symbol img")
        .evaluate((e) => getComputedStyle(e).transform)),
  });
}
for (const route of [
  "/",
  "/contact",
  "/services",
  "/solutions",
  "/products",
  "/portfolio/projects/travel-nepal",
]) {
  const r = await p.goto("http://localhost:8082" + route);
  results.push({ route, status: r.status() });
}
const r = await p.request.get(
  "http://localhost:8082/portfolio/downloads/Blitz-Elements-Company-Portfolio.pdf",
);
results.push({ pdf: r.status(), type: r.headers()["content-type"] });
await fs.writeFile(
  "docs/portfolio-integration/review2.json",
  JSON.stringify(results, null, 2),
);
await b.close();
