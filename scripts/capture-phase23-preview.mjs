import { chromium } from "playwright";
import { mkdir } from "node:fs/promises";
import { join } from "node:path";
const out = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase23-after",
);
await mkdir(out, { recursive: true });
const b = await chromium.launch();
try {
  for (const width of [390, 1440]) {
    const c = await b.newContext({ viewport: { width, height: 900 } });
    await c.route("**/*", (r) =>
      r.request().resourceType() === "script" ? r.abort() : r.continue(),
    );
    const p = await c.newPage();
    await p.goto("http://localhost:3002/login", {
      waitUntil: "domcontentloaded",
    });
    await p.waitForFunction(
      () => document.querySelector("#blitz-app-loader img")?.naturalWidth > 0,
    );
    await p.waitForTimeout(800);
    await p.locator(".blitz-energy-pulse").evaluate((e) => {
      for (const a of e.getAnimations()) {
        a.pause();
        a.currentTime = 450;
      }
    });
    await p.screenshot({ path: join(out, "loader-energy-" + width + ".png") });
    await c.close();
    const normal = await b.newContext({ viewport: { width, height: 900 } });
    const page = await normal.newPage();
    for (const [path, name] of [
      ["login", "login"],
      ["forgot-password", "forgot-password"],
    ]) {
      await page.goto("http://localhost:3002/" + path);
      await page.locator("#blitz-app-loader").waitFor({ state: "hidden" });
      await page
        .getByRole("button", {
          name: path === "login" ? "Sign In" : "Send recovery link",
          exact: true,
        })
        .waitFor();
      await page.screenshot({
        path: join(out, name + "-" + width + ".png"),
        fullPage: true,
      });
    }
    await normal.close();
  }
  console.log(
    "Final empty authentication captures and representative CSS energy frames saved; full animation recording remains unpaused.",
  );
} finally {
  await b.close();
}
