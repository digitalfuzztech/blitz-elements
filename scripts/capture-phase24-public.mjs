import { chromium } from "playwright";
import assert from "node:assert/strict";
import { join } from "node:path";
const out = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase24-after",
);
const b = await chromium.launch();
let checks = 0;
try {
  const p = await b.newPage();
  await p.goto("http://localhost:3001/");
  for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await p.setViewportSize({ width, height: 900 });
    await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
    const nav = p.locator('nav[aria-label="Main"]');
    const brand = nav.locator('a[aria-label="Blitz Elements home"]');
    assert.match(await brand.textContent(), /Blitz\s*Elements/);
    checks++;
    assert.ok(await brand.locator("img").evaluate((e) => e.naturalWidth > 0));
    checks++;
    assert.ok(
      await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth + 1,
      ),
    );
    checks++;
    if ([390, 1440].includes(width)) {
      await nav.screenshot({ path: join(out, `header-${width}.png`) });
      await p.screenshot({ path: join(out, `homepage-${width}.png`) });
    }
  }
  console.log(
    `Passed ${checks} horizontal-header, image and document-overflow checks across eight widths.`,
  );
} finally {
  await b.close();
}
