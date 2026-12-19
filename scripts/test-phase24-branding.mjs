import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { join } from "node:path";
import { execFileSync } from "node:child_process";
const origin = "http://localhost:3002",
  root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation"),
  out = join(root, "phase24-after");
await mkdir(out, { recursive: true });
const b = await chromium.launch();
let n = 0;
const errors = [];
function check(v, label) {
  assert.ok(v, label);
  n++;
}
async function ready(p) {
  await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
}
async function capture(p, name) {
  await p.screenshot({
    path: join(out, name + ".png"),
    fullPage: true,
    animations: "disabled",
    mask: [
      p.locator("input[type=password]"),
      p.locator("input[autocomplete=one-time-code]"),
    ],
  });
}
try {
  const c = await b.newContext();
  const p = await c.newPage();
  p.on("pageerror", (e) => errors.push(e.name));
  for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await p.setViewportSize({ width, height: 900 });
    for (const path of [
      "/login",
      "/forgot-password",
      "/reset-password",
      "/activate-account",
      "/security/verify",
      "/",
      "/services",
      "/industries",
      "/contact",
      "/portfolio",
    ]) {
      await p.goto(origin + path);
      await ready(p);
      check(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `No overflow ${path} ${width}`,
      );
      check(
        (await p
          .locator("img")
          .evaluateAll(
            (xs) => xs.filter((x) => x.complete && x.naturalWidth === 0).length,
          )) === 0,
        "No broken images",
      );
      if (path === "/login") {
        await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
        const mark = p.locator('aside a[aria-label="Blitz Elements home"] img');
        check(
          (await mark.getAttribute("src")).includes("blitz-white-384"),
          "Dark authentication white asset",
        );
        check(
          (await mark.evaluate(
            (e) => getComputedStyle(e.parentElement).backgroundColor,
          )) === "rgba(0, 0, 0, 0)",
          "No artificial logo background",
        );
        if ([390, 1440].includes(width)) await capture(p, "login-" + width);
      }
      if (path === "/") {
        const nav = p.locator('nav[aria-label="Main"]');
        check(
          (
            await nav
              .locator('a[aria-label="Blitz Elements home"] img')
              .getAttribute("src")
          ).includes("blitz-icon-384"),
          "Bright header official full-color asset",
        );
        const footer = p.locator("footer").last();
        await footer.scrollIntoViewIfNeeded();
        check(
          (
            await footer
              .locator('a[aria-label="Blitz Elements home"] img')
              .getAttribute("src")
          ).includes("blitz-white-384"),
          "White footer asset",
        );
        if ([390, 1440].includes(width))
          await footer.screenshot({
            path: join(out, "footer-" + width + ".png"),
          });
      }
    }
  }
  await p.goto(origin + "/portfolio/print");
  check(
    (await p.locator("#blitz-app-loader").count()) === 0,
    "No loader in print publication",
  );
  await p.goto(origin + "/");
  await ready(p);
  await p.evaluate(
    () =>
      (window.__phase23Loader = document.getElementById("blitz-app-loader")),
  );
  await p
    .getByRole("link", { name: "Explore products", exact: true })
    .first()
    .click();
  await p.waitForURL("**/products");
  check(
    await p.evaluate(
      () =>
        window.__phase23Loader ===
          document.getElementById("blitz-app-loader") &&
        window.__phase23Loader.dataset.ready === "true",
    ),
    "No replay on client navigation",
  );
  await p.goBack();
  await ready(p);
  await p.goForward();
  await ready(p);
  check(true, "Back/forward navigation");
  await p.reload();
  await ready(p);
  check(
    await p.evaluate(
      () => getComputedStyle(document.documentElement).overflowY !== "hidden",
    ),
    "Reload unlocks scrolling",
  );
  await c.close();
  const blocked = await b.newContext();
  await blocked.route("**/*", (r) =>
    r.request().resourceType() === "script" ? r.abort() : r.continue(),
  );
  const bp = await blocked.newPage();
  for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
    await bp.setViewportSize({ width, height: 900 });
    await bp.goto(origin + "/login", { waitUntil: "domcontentloaded" });
    await bp.waitForFunction(
      () => document.querySelector("#blitz-app-loader img")?.naturalWidth > 0,
    );
    await bp.waitForTimeout(800); // Measure the settled logo, after its intentional 3% entrance scale.
    const values = await bp.locator("#blitz-app-loader").evaluate((e) => {
      const i = e.querySelector(".blitz-loader-mark").getBoundingClientRect();
      const t = e.querySelector(".blitz-energy").getBoundingClientRect();
      return {
        background: getComputedStyle(e).backgroundImage,
        x: i.x + i.width / 2,
        w: i.width,
        bar: t.width,
        value: e
          .querySelector("[role=progressbar]")
          .getAttribute("aria-valuenow"),
        overflow: getComputedStyle(document.documentElement).overflowY,
      };
    });
    check(
      values.background.includes("radial-gradient"),
      "Layered bright gradient",
    );
    check(
      Math.abs(values.x - width / 2) < 2 && values.w >= 130,
      "Centered recognizable icon",
    );
    check(values.bar >= 150 && values.bar <= 300, "Proportional energy track");
    check(values.value === null, "No fabricated percentage");
    check(values.overflow === "hidden", "Only active loader locks scroll");
    if ([390, 1440].includes(width)) {
      await bp.waitForTimeout(350);
      await bp.screenshot({ path: join(out, "loader-" + width + ".png") });
    }
  }
  await bp
    .locator("#blitz-app-loader")
    .waitFor({ state: "hidden", timeout: 11000 });
  check(
    await bp.evaluate(
      () =>
        getComputedStyle(document.documentElement).overflowY !== "hidden" &&
        getComputedStyle(document.body).overflowY !== "hidden",
    ),
    "CSS failure fallback releases scrolling",
  );
  await blocked.close();
  const reduced = await b.newContext({ reducedMotion: "reduce" });
  const rp = await reduced.newPage();
  await rp.goto(origin + "/login");
  await ready(rp);
  check(
    (await rp
      .locator(".blitz-loader-mark")
      .evaluate((e) => getComputedStyle(e).animationName)) === "none",
    "Reduced motion static mark",
  );
  await reduced.close();
  const failed = await b.newContext();
  await failed.route("**/*blitz-icon-384*", (r) =>
    r.request().resourceType() === "image" ? r.abort() : r.continue(),
  );
  const fp = await failed.newPage();
  await fp.goto(origin + "/login");
  await ready(fp);
  await fp.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  check(
    await fp.evaluate(
      () => getComputedStyle(document.documentElement).overflowY !== "hidden",
    ),
    "Failed icon cannot block application",
  );
  await failed.close();
  const nojs = await b.newContext({ javaScriptEnabled: false });
  const nj = await nojs.newPage();
  await nj.goto(origin + "/login");
  check(
    (await nj
      .locator("#blitz-app-loader")
      .evaluate((e) => getComputedStyle(e).display)) === "none",
    "No-script fallback",
  );
  await nojs.close();
  const users = JSON.parse(
    await readFile(join(root, "phase21-browser-accounts.json"), "utf8"),
  );
  for (const role of ["internal_admin", "products_admin"]) {
    const ctx = await b.newContext();
    const u = users[role];
    async function post(path, data) {
      const state = await (
        await ctx.request.get(origin + "/api/v1/auth/session")
      ).json();
      return ctx.request.post(origin + "/api/v1" + path, {
        headers: { Origin: origin, "X-CSRF-Token": state.csrfToken },
        data,
      });
    }
    check(
      (
        await post("/auth/login", {
          identifier: u.identifier,
          password: u.password,
        })
      ).ok(),
      "Actual password login",
    );
    check(
      (
        await post("/auth/mfa/verify", {
          code: execFileSync(
            "php",
            [
              "backend/tests/phase21-factor.php",
              "--isolated-data-approved",
              role,
            ],
            { encoding: "utf8" },
          ).trim(),
        })
      ).ok(),
      "Actual authenticator challenge",
    );
    const page = await ctx.newPage();
    await page.goto(
      origin +
        "/admin/" +
        (role === "internal_admin" ? "internal" : "products"),
    );
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .waitFor();
    await ready(page);
    for (const width of [360, 390, 430, 768, 1024, 1280, 1440, 1920]) {
      await page.setViewportSize({ width, height: 900 });
      check(
        await page.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        "Dashboard overflow",
      );
      if (width >= 1024) {
        const logo = page.locator("aside img").first();
        check(
          (await logo.getAttribute("src")).includes("blitz-white-384"),
          "Dark dashboard white asset",
        );
        check(
          await logo.evaluate((e) => e.getBoundingClientRect().height >= 140),
          "Prominent sidebar logo",
        );
      } else {
        await page
          .getByRole("button", { name: "Open navigation", exact: true })
          .click();
        check(
          (
            await page
              .getByRole("dialog")
              .locator("img")
              .first()
              .getAttribute("src")
          ).includes("blitz-white-384"),
          "White mobile drawer asset",
        );
        await page.keyboard.press("Escape");
      }
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click();
      await page.getByRole("menu").waitFor();
      check(
        await page.getByRole("menu").evaluate((e) => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
        "Account menu preserved",
      );
      await page.keyboard.press("Escape");
      if ([390, 1440].includes(width)) await capture(page, role + "-" + width);
    }
    await ctx.close();
  }
  const recordings = join(out, "recordings");
  await mkdir(recordings, { recursive: true });
  const video = await b.newContext({
    viewport: { width: 1440, height: 900 },
    recordVideo: { dir: recordings, size: { width: 1440, height: 900 } },
  });
  let release = 0;
  await video.route("**/*", async (r) => {
    if (r.request().resourceType() === "script") {
      release ||= Date.now() + 1200;
      const ms = Math.max(0, release - Date.now());
      if (ms) await new Promise((f) => setTimeout(f, ms));
    }
    await r.continue();
  });
  const vp = await video.newPage();
  await vp.goto(origin + "/login");
  await ready(vp);
  await vp.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  await vp.waitForTimeout(400);
  const recording = vp.video();
  await video.close();
  await copyFile(await recording.path(), join(out, "ignition-desktop.webm"));
  check(true, "Real slow-script ignition recording");
  check(errors.length === 0, "No browser errors");
  await writeFile(
    join(out, "results.json"),
    JSON.stringify({ checks: n, recording: "ignition-desktop.webm" }),
  );
  console.log(
    `Passed ${n} Phase 2.4 branding, responsive, loader, failure, print and real admin-browser checks. Private captures/recording saved.`,
  );
} finally {
  await b.close();
}
