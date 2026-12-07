import { chromium } from "playwright";
import fs from "node:fs/promises";
const browser = await chromium.launch();
const page = await browser.newPage({
  viewport: { width: 1123, height: 794 },
  deviceScaleFactor: 1,
});
await page.goto(
  (process.env.PORTFOLIO_URL || "http://localhost:8082") + "/portfolio/print",
  { waitUntil: "networkidle" },
);
await page.evaluate(async () => {
  await document.fonts.ready;
  await Promise.all(
    [...document.images].map((i) => i.decode().catch(() => {})),
  );
});
await page.emulateMedia({ media: "print" });
await fs.mkdir("docs/portfolio-integration/pdf/pdf", { recursive: true });
const sheets = page.locator(".sheet");
if ((await sheets.count()) !== 16) throw Error("Expected 16 publication pages");
for (let i = 0; i < (await sheets.count()); i++) {
  await sheets
    .nth(i)
    .screenshot({
      path: `docs/portfolio-integration/pdf/pdf/page-${String(i + 1).padStart(2, "0")}.png`,
    });
}
const check = await sheets.evaluateAll((ss) =>
  ss.map((s, i) => ({
    page: i + 1,
    overflow: s.scrollHeight > s.clientHeight,
    broken: [...s.querySelectorAll("img")].filter((x) => !x.naturalWidth)
      .length,
  })),
);
if (check.some((x) => x.overflow || x.broken))
  throw Error(JSON.stringify(check));
await page.pdf({
  path: "public/portfolio/downloads/Blitz-Elements-Company-Portfolio.pdf",
  format: "A4",
  landscape: true,
  printBackground: true,
  preferCSSPageSize: true,
  tagged: true,
});
await fs.writeFile(
  "docs/portfolio-integration/pdf/pdf-checks.json",
  JSON.stringify(check, null, 2),
);
console.log("Generated", check.length, "pages");
await browser.close();
