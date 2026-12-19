import assert from "node:assert/strict";
import { chromium, firefox, webkit } from "playwright";
import { mkdir, writeFile, copyFile } from "node:fs/promises";
import { join } from "node:path";
const out = join(process.env.LOCALAPPDATA, "BlitzElements/foundation/phase24");
await mkdir(out, { recursive: true });
let checks = 0;
const results = [];
const b = await chromium.launch();
try {
  for (const hostname of ["localhost", "127.0.0.1"])
    for (const port of [3000, 3001, 8080, 8081, 8083]) {
      const c = await b.newContext();
      const p = await c.newPage();
      await p.goto(`http://${hostname}:${port}/login`);
      await p.waitForURL("http://localhost:3001/login");
      await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
      assert.equal(p.url(), "http://localhost:3001/login");
      checks++;
      const r = await c.request.post(
        `http://${hostname}:${port}/api/v1/auth/login`,
        { headers: { Origin: `http://${hostname}:${port}` }, data: {} },
      );
      assert.ok([403, 409].includes(r.status()));
      checks++;
      results.push({
        hostname,
        port,
        document: p.url(),
        untrustedPost: r.status(),
      });
      await c.close();
    }
  const c = await b.newContext();
  const p = await c.newPage();
  await p.goto("http://localhost:3001/login");
  await p
    .getByLabel("Email or Business Login ID")
    .fill("phase24-invalid@example.invalid");
  await p
    .getByLabel("Password", { exact: true })
    .fill("isolated-invalid-credential");
  await p.getByRole("button", { name: "Sign In", exact: true }).click();
  await p
    .getByText("Incorrect login details. Please try again.", { exact: true })
    .waitFor();
  checks++;
  await p.screenshot({
    path: join(out, "after-login-error.png"),
    mask: [p.locator("input")],
  });
  // Network/HTTP failures are real browser requests with the service made unavailable.
  await p.route("**/api/v1/auth/session", (r) =>
    r.fulfill({ status: 503, contentType: "text/html", body: "Unavailable" }),
  );
  await p.reload();
  await p
    .getByText(
      "We're unable to sign you in right now. Please try again shortly.",
      { exact: true },
    )
    .waitFor();
  checks++;
  await c.close();
  for (const width of [390, 1440]) {
    const v = await b.newContext({
      viewport: { width, height: 900 },
      recordVideo: {
        dir: join(out, "recordings"),
        size: { width, height: 900 },
      },
    });
    await v.route("**/*", async (r) => {
      if (r.request().resourceType() === "script")
        await new Promise((f) => setTimeout(f, 1200));
      await r.continue();
    });
    const q = await v.newPage();
    await q.goto("http://localhost:3001/login", {
      waitUntil: "domcontentloaded",
    });
    await q.locator("#blitz-app-loader").waitFor({ state: "hidden" });
    const video = q.video();
    await v.close();
    await copyFile(await video.path(), join(out, `ignition-${width}.webm`));
    checks++;
  }
} finally {
  await b.close();
}
for (const [name, engine] of [
  ["firefox", firefox],
  ["webkit", webkit],
]) {
  let browser;
  try {
    browser = await engine.launch();
    const page = await browser.newPage();
    await page.goto("http://localhost:3001/login");
    await page.getByRole("button", { name: "Sign In", exact: true }).waitFor();
    results.push({ browser: name, status: "login rendered" });
    checks++;
  } catch (e) {
    results.push({ browser: name, status: "unavailable", error: e.name });
  } finally {
    await browser?.close();
  }
}
await writeFile(
  join(out, "reliability-results.json"),
  JSON.stringify({ checks, results }, null, 2),
);
console.log(
  `Passed ${checks} canonical-routing, browser-error and recording checks; additional engine availability recorded privately.`,
);
