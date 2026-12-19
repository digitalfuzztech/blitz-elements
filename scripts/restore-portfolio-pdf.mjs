import { spawn } from "node:child_process";
import { once } from "node:events";
import { mkdir } from "node:fs/promises";
import { chromium } from "playwright";
// One-time public asset generation, never a production build dependency.
const origin = "http://localhost:3199";
const child = spawn(process.execPath, [".output/server/index.mjs"], {
  env: {
    ...process.env,
    HOST: "127.0.0.1",
    PORT: "3199",
    NITRO_HOST: "127.0.0.1",
    NITRO_PORT: "3199",
  },
  stdio: "ignore",
});
try {
  let ready = false;
  for (let i = 0; i < 80; i++) {
    if (child.exitCode !== null) throw Error("PDF preview failed to start.");
    try {
      await fetch(origin + "/portfolio/print");
      ready = true;
      break;
    } catch {
      await new Promise((r) => setTimeout(r, 200));
    }
  }
  if (!ready) throw Error("PDF preview unavailable.");
  const browser = await chromium.launch();
  try {
    const page = await browser.newPage({
      viewport: { width: 1123, height: 794 },
    });
    await page.goto(origin + "/portfolio/print", { waitUntil: "networkidle" });
    await page.evaluate(async () => {
      await document.fonts.ready;
      await Promise.all(
        [...document.images].map((i) => i.decode().catch(() => {})),
      );
    });
    await page.emulateMedia({ media: "print" });
    if ((await page.locator(".sheet").count()) !== 16)
      throw Error("Expected existing 16-page portfolio.");
    await mkdir("public/downloads", { recursive: true });
    await page.pdf({
      path: "public/downloads/Blitz-Elements-Company-Portfolio.pdf",
      printBackground: true,
      preferCSSPageSize: true,
    });
    console.log(
      "Generated public portfolio PDF from the unchanged 16-page print layout.",
    );
  } finally {
    await browser.close();
  }
} finally {
  child.kill();
  if (child.exitCode === null) await once(child, "exit");
}
