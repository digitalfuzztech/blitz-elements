import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation"),
  dir = join(root, "phase23-before");
await mkdir(dir, { recursive: true });
const b = await chromium.launch();
try {
  const c = await b.newContext();
  const p = await c.newPage();
  await p.goto("http://localhost:3002/login");
  await p.getByRole("button", { name: "Sign In", exact: true }).waitFor();
  await p.screenshot({ path: join(dir, "login.png"), fullPage: true });
  await p.goto("http://localhost:3002/");
  await p.locator("footer").last().scrollIntoViewIfNeeded();
  await p
    .locator("footer")
    .last()
    .screenshot({ path: join(dir, "footer.png") });
  const broken = await b.newContext();
  await broken.route("**/*", (r) =>
    r.request().resourceType() === "script" ? r.abort() : r.continue(),
  );
  const bp = await broken.newPage();
  await bp.goto("http://localhost:3002/login", {
    waitUntil: "domcontentloaded",
  });
  await bp.screenshot({ path: join(dir, "loader.png") });
  await broken.close();
  const users = JSON.parse(
    await readFile(join(root, "phase21-browser-accounts.json"), "utf8"),
  );
  for (const role of ["internal_admin", "products_admin"]) {
    const ctx = await b.newContext();
    async function post(path, data) {
      const s = await (
        await ctx.request.get("http://localhost:3002/api/v1/auth/session")
      ).json();
      return ctx.request.post("http://localhost:3002/api/v1" + path, {
        headers: {
          Origin: "http://localhost:3002",
          "X-CSRF-Token": s.csrfToken,
        },
        data,
      });
    }
    const u = users[role];
    if (
      !(
        await post("/auth/login", {
          identifier: u.identifier,
          password: u.password,
        })
      ).ok()
    )
      throw Error("Fixture login failed");
    if (
      !(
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
      ).ok()
    )
      throw Error("Fixture factor failed");
    const page = await ctx.newPage();
    await page.goto(
      "http://localhost:3002/admin/" +
        (role === "internal_admin" ? "internal" : "products"),
    );
    await page
      .getByRole("button", { name: "Account menu", exact: true })
      .waitFor();
    await page.screenshot({ path: join(dir, role + ".png"), fullPage: true });
    await ctx.close();
  }
  await writeFile(
    join(root, "phase21-browser-accounts.json"),
    JSON.stringify(users),
  );
  console.log(
    "Before captures saved privately: loader, login, footer and both admin dashboards. Only isolated fixture sessions used.",
  );
} finally {
  await b.close();
}
