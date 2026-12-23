import assert from "node:assert/strict";
import { spawn, execFile } from "node:child_process";
import { once } from "node:events";
import { promisify } from "node:util";
import { createServer } from "node:net";
import { chromium } from "playwright";

const origin = "http://127.0.0.1:3199";
const probe = createServer();
await new Promise((resolve, reject) =>
  probe.once("error", reject).listen(3199, "127.0.0.1", resolve),
);
await new Promise((resolve) => probe.close(resolve));
const child = spawn(process.execPath, [".output/server/index.mjs"], {
  env: {
    ...process.env,
    APP_ENV: "production",
    HOST: "127.0.0.1",
    NITRO_HOST: "127.0.0.1",
    PORT: "3199",
    NITRO_PORT: "3199",
  },
  stdio: "ignore",
});
let browser;
try {
  let ready = false;
  for (let i = 0; i < 100; i++) {
    assert.equal(child.exitCode, null);
    try {
      ready = (await fetch(origin)).ok;
    } catch {
      /* Wait for owned listener. */
    }
    if (ready) break;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  assert.ok(ready);
  const smoke = await promisify(execFile)(process.execPath, [
    "scripts/smoke-routes.mjs",
    origin,
  ]);
  process.stdout.write(smoke.stdout);
  const pdf = await fetch(
    origin + "/downloads/Blitz-Elements-Company-Portfolio.pdf",
  );
  assert.equal(pdf.status, 200);
  assert.equal(
    Buffer.from(await pdf.arrayBuffer())
      .subarray(0, 5)
      .toString(),
    "%PDF-",
  );
  browser = await chromium.launch();
  const page = await browser.newPage();
  await page.emulateMedia({ reducedMotion: "reduce" });
  for (const path of ["/", "/portfolio", "/login", "/purchase"]) {
    await page.goto(origin + path);
    for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 950 });
      assert.ok(
        await page.locator("h1").first().isVisible(),
        path + " heading",
      );
      assert.ok(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        path + " overflow",
      );
      await page.evaluate(() => {
        document.body.tabIndex = -1;
        document.body.focus();
        document.body.removeAttribute("tabindex");
      });
      for (let attempt = 0; attempt < 3; attempt++) {
        await page.keyboard.press("Tab");
        if (await page.evaluate(() => document.activeElement !== document.body))
          break;
      }
      assert.ok(
        await page.evaluate(() => document.activeElement !== document.body),
        path + " keyboard focus",
      );
    }
  }
  console.log(
    "PASS: final Node artifact public/private route landmarks, headings, metadata, footer boundaries, PDF download and eight-width public/auth/purchase keyboard/reduced-motion/overflow checks.",
  );
} finally {
  await browser?.close();
  child.kill();
  if (child.exitCode === null) await once(child, "exit");
}
