import assert from "node:assert/strict";
import { chromium } from "playwright";
import { readFile, mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const origin = "http://localhost:3002",
  root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation"),
  images = join(root, "phase22-screenshots");
await mkdir(images, { recursive: true });
const b = await chromium.launch();
let n = 0;
const failures = [];
function check(v, label) {
  assert.ok(v, label);
  n++;
}
async function ready(p) {
  await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
}
async function shot(p, name) {
  await p.screenshot({
    path: join(images, name + ".png"),
    fullPage: true,
    animations: "disabled",
    mask: [
      p.locator("input[type=password]"),
      p.locator("input[autocomplete=one-time-code]"),
      p.locator('[aria-label="Recovery codes"]'),
      p.locator('img[alt="Private authenticator enrollment QR code"]'),
      p.locator('[aria-label="Manual setup key"]'),
    ],
  });
}
async function post(c, path, data) {
  const s = await (await c.request.get(origin + "/api/v1/auth/session")).json();
  return c.request.post(origin + "/api/v1" + path, {
    headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
    data,
  });
}
try {
  const c = await b.newContext();
  const p = await c.newPage();
  p.on("pageerror", (e) => failures.push(e.name));
  const html = await (await c.request.get(origin + "/login")).text();
  check(html.includes('id="blitz-app-loader"'), "SSR initial loader");
  check(
    !html.includes("Checking Your Browser"),
    "No fake browser verification",
  );
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
    await p.setViewportSize({ width, height: 900 });
    for (const path of [
      "/",
      "/services",
      "/products",
      "/industries",
      "/login",
      "/forgot-password",
      "/reset-password",
    ]) {
      await p.goto(origin + path);
      await ready(p);
      if (path === "/login")
        await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
      check(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= innerWidth + 1,
        ),
        `${path} overflow ${width}`,
      );
      if (
        path === "/" ||
        path === "/services" ||
        path === "/products" ||
        path === "/industries"
      ) {
        const strips = p.locator(".mobile-card-strip");
        const count = await strips.count();
        check(count > 0, "Card sections present");
        for (let i = 0; i < count; i++) {
          const strip = strips.nth(i);
          await strip.scrollIntoViewIfNeeded();
          const before = await strip.evaluate((e) => ({
            flow: getComputedStyle(e).gridAutoFlow,
            columns: getComputedStyle(e).gridTemplateColumns,
            scroll: e.scrollWidth,
            client: e.clientWidth,
          }));
          if (width < 640) {
            check(
              before.flow === "column" && before.scroll > before.client,
              "Native horizontal cards",
            );
            await strip.evaluate((e) =>
              e.scrollTo({ left: e.scrollWidth, behavior: "instant" }),
            );
            await p.waitForTimeout(120);
            check(
              await strip.evaluate(
                (e) =>
                  e.scrollLeft > 0 &&
                  e.lastElementChild.getBoundingClientRect().right <=
                    e.getBoundingClientRect().right + 3,
              ),
              "Last card reachable",
            );
            await strip.focus();
            check(
              await strip.evaluate((e) => document.activeElement === e),
              "Keyboard scroll region",
            );
          } else check(before.flow !== "column", "Desktop grid retained");
        }
        check(
          (await p
            .locator('nav[aria-label="Main"]')
            .locator("..")
            .getByText("Book Demo", { exact: true })
            .count()) === 0,
          "No header Book Demo",
        );
      }
      if (
        [1440, 390].includes(width) &&
        ["/", "/login", "/forgot-password"].includes(path)
      ) {
        await p.evaluate(() => window.scrollTo(0, 0));
        await shot(
          p,
          (path === "/" ? "homepage" : path.slice(1)) + "-" + width,
        );
      }
    }
  }
  await p.setViewportSize({ width: 390, height: 844 });
  await p.goto(origin + "/");
  await ready(p);
  await p.waitForFunction(
    () => !document.querySelector('[aria-label="Checking account session"]'),
  );
  await p.getByRole("button", { name: "Open menu", exact: true }).click();
  const login = p.getByRole("link", { name: "Login", exact: true });
  await login.waitFor({ state: "visible" });
  check(
    (await login.getAttribute("class")).includes("gradient-brand"),
    "Mobile auth uses former demo style",
  );
  await login.click();
  await p.waitForURL("**/login");
  await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  await p
    .getByLabel("Password", { exact: true })
    .fill("private-visibility-fixture");
  await p.getByRole("button", { name: "Show password", exact: true }).click();
  check(
    (await p.getByLabel("Password", { exact: true }).getAttribute("type")) ===
      "text",
    "Eye shows password",
  );
  check(p.url().endsWith("/login"), "Eye does not submit");
  await p.getByRole("button", { name: "Hide password", exact: true }).click();
  check(
    (await p.getByLabel("Password", { exact: true }).getAttribute("type")) ===
      "password",
    "Eye hides password",
  );
  await p.goto(origin + "/reset-password");
  await p.getByLabel("New password", { exact: true }).waitFor();
  await p
    .getByRole("button", { name: "Show password", exact: true })
    .first()
    .click();
  check(
    (await p
      .getByLabel("Confirm password", { exact: true })
      .getAttribute("type")) === "password",
    "Visibility local to field",
  );
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.reload();
  await ready(p);
  check(
    (await p
      .locator("#blitz-app-loader img")
      .evaluate((e) => getComputedStyle(e).animationName)) === "none",
    "Reduced motion loader",
  );
  await c.close();
  // Real SSR page with application scripts unavailable: CSS must remove the overlay safely.
  const broken = await b.newContext();
  await broken.route("**/*", (r) =>
    r.request().resourceType() === "script" ? r.abort() : r.continue(),
  );
  const bp = await broken.newPage();
  await bp.goto(origin + "/login", { waitUntil: "domcontentloaded" });
  await bp.screenshot({ path: join(images, "initial-loader.png") });
  await bp
    .locator("#blitz-app-loader")
    .waitFor({ state: "hidden", timeout: 12000 });
  check(true, "Initialization failure loader failsafe");
  await broken.close();
  const users = JSON.parse(
    await readFile(join(root, "phase2-browser-accounts.json"), "utf8"),
  );
  for (const role of ["internal_admin", "products_admin"]) {
    const ctx = await b.newContext();
    const page = await ctx.newPage();
    const u = users[role];
    let r = await post(ctx, "/auth/login", {
      identifier: u.identifier,
      password: u.password,
    });
    check(r.status() === 200, "Real password auth");
    r = await post(ctx, "/auth/mfa/verify", { code: u.recoveryCodes.shift() });
    check(r.status() === 200, "Real second factor");
    const dest =
      role === "internal_admin" ? "/admin/internal" : "/admin/products";
    await page.goto(origin + dest);
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .waitFor();
    await ready(page);
    for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
      await page.setViewportSize({ width, height: 900 });
      await page
        .getByRole("button", { name: "Account menu", exact: true })
        .click();
      const menu = page.getByRole("menu");
      await menu.waitFor();
      check(
        (await menu.getByText(u.identifier, { exact: true }).count()) === 1,
        "Actual account identifier",
      );
      check(
        await menu.evaluate((e) => {
          const r = e.getBoundingClientRect();
          return r.left >= 0 && r.right <= innerWidth;
        }),
        "Menu within viewport",
      );
      check(
        (await menu
          .getByRole("menuitem", { name: "Trusted Devices", exact: true })
          .getAttribute("href")) === "/account/security#trusted-devices",
        "Trusted devices route",
      );
      if ([1440, 390].includes(width))
        await shot(page, role + "-account-" + width);
      await page.keyboard.press("Escape");
      await menu.waitFor({ state: "hidden" });
      check(
        await page
          .getByRole("button", { name: "Account menu", exact: true })
          .evaluate((e) => document.activeElement === e),
        "Escape restores focus",
      );
    }
    await page.setViewportSize({ width: 1440, height: 900 });
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .click();
    await page.mouse.click(10, 850);
    await page.getByRole("menu").waitFor({ state: "hidden" });
    check(true, "Outside click closes");
    await page.goto(origin + "/");
    await page
      .getByRole("link", { name: "Dashboard", exact: true })
      .first()
      .waitFor();
    check(
      (await page
        .getByRole("link", { name: "Dashboard", exact: true })
        .first()
        .getAttribute("href")) === dest,
      "Role destination retained",
    );
    check(
      (
        await page
          .getByRole("link", { name: "Dashboard", exact: true })
          .first()
          .getAttribute("class")
      ).includes("gradient-brand"),
      "Dashboard branded action",
    );
    await page.goto(origin + dest);
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .click();
    await page
      .getByRole("menuitem", {
        name:
          role === "internal_admin"
            ? "Sign Out"
            : "Sign out and forget this device",
        exact: true,
      })
      .click();
    await page.waitForURL("**/login");
    check(
      (await (await ctx.request.get(origin + "/api/v1/auth/session")).json())
        .stage === "anonymous",
      "Menu logout backend session revoked",
    );
    await ctx.close();
  }
  await writeFile(
    join(root, "phase2-browser-accounts.json"),
    JSON.stringify(users),
  );
  check(failures.length === 0, "No browser page errors");
  console.log(
    `Passed ${n} Phase 2.2 real browser/responsive/loader/menu/password/card assertions. Screenshots stored privately.`,
  );
} finally {
  await b.close();
}
