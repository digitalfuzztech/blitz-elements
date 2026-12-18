import assert from "node:assert/strict";
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
import { chromium } from "playwright";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const accounts = JSON.parse(
  await readFile(join(root, "phase2-browser-accounts.json"), "utf8"),
);
const origin = "http://localhost:3002";
const b = await chromium.launch();
let checks = 0;
const errors = [];
const images = join(root, "phase2-screenshots");
await mkdir(images, { recursive: true });
async function post(ctx, path, data) {
  const s = await (
    await ctx.request.get(origin + "/api/v1/auth/session")
  ).json();
  return ctx.request.post(origin + "/api/v1" + path, {
    headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
    data,
  });
}
async function login(ctx, page, role) {
  const u = accounts[role];
  await page.goto(origin + "/login");
  await page.getByLabel("Email or Business Login ID").fill(u.identifier);
  await page.getByLabel("Password", { exact: true }).fill(u.password);
  await page.getByRole("button", { name: "Sign In", exact: true }).click();
  await page.waitForURL("**/security/verify");
  assert.equal(
    (
      await ctx.request.get(origin + "/api/v1/administration/bootstrap")
    ).status(),
    403,
  );
  checks++;
  await page
    .getByRole("button", { name: "Use a recovery code", exact: true })
    .click();
  await page
    .getByLabel("Recovery code", { exact: true })
    .fill(u.recoveryCodes.shift());
  await page.getByRole("button", { name: "Verify second factor" }).click();
  await page.waitForURL(
    role === "internal_admin"
      ? "**/admin/internal"
      : role === "products_admin"
        ? "**/admin/products"
        : "**/account/verify/" + role,
  );
}
async function shot(p, name) {
  await p.screenshot({
    path: join(images, name + ".png"),
    fullPage: true,
    mask: [
      p.locator("input[type=password]"),
      p.locator("input[autocomplete=one-time-code]"),
    ],
  });
}
async function mutateDialog(p, button, reason) {
  await p.getByRole("button", { name: button, exact: true }).click();
  const d = p.getByRole("dialog");
  await d.getByLabel("Reason", { exact: true }).fill(reason);
  await d.getByRole("button", { name: "Confirm action" }).click();
  await d.waitFor({ state: "hidden" });
}
try {
  for (const role of ["internal_admin", "products_admin"]) {
    const ctx = await b.newContext();
    const p = await ctx.newPage();
    p.on("pageerror", (e) => errors.push(e.name));
    await login(ctx, p, role);
    await p.getByRole("heading", { name: "Overview", exact: true }).waitFor();
    await p
      .getByText(
        role === "internal_admin"
          ? "Your administrative identity"
          : "Launched Products",
        { exact: true },
      )
      .waitFor();
    checks++;
    for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
      await p.setViewportSize({ width, height: 1000 });
      assert.ok(
        await p.evaluate(
          () => document.documentElement.scrollWidth <= window.innerWidth + 1,
        ),
      );
      checks++;
      if ([1440, 390].includes(width)) await shot(p, role + "-" + width);
      if (width === 390) {
        await p.getByRole("button", { name: "Open navigation" }).click();
        await p
          .getByRole("dialog")
          .getByRole("heading", { name: "Administration navigation" })
          .waitFor();
        await p.keyboard.press("Escape");
        checks++;
      }
    }
    await p.setViewportSize({ width: 1440, height: 1000 });
    const family = role === "internal_admin" ? "internal" : "products";
    const views =
      family === "internal"
        ? [
            "activities",
            "notifications",
            "profile",
            "website",
            "portfolio",
            "crm",
            "inbox",
            "tasks",
          ]
        : [
            "subscribers",
            "businesses",
            "members",
            "invitations",
            "catalogue",
            "security",
            "legacy",
            "audit",
            "notifications",
            "profile",
          ];
    for (const view of views) {
      await p.goto(origin + "/admin/" + family + "?view=" + view);
      await p.getByRole("heading", { level: 1 }).waitFor();
      await p.waitForFunction(
        () =>
          !document.body.innerText.includes("Loading authorized recordsï¿½"),
      );
      assert.equal(await p.locator("[role=alert]").count(), 0);
      checks++;
      if (["catalogue", "invitations", "subscribers", "audit"].includes(view))
        await shot(p, role + "-" + view);
    }
    if (family === "internal") {
      assert.equal(
        (
          await ctx.request.get(origin + "/api/v1/administration/subscribers")
        ).status(),
        403,
      );
      assert.equal(
        (
          await ctx.request.get(
            origin + "/api/v1/administration/products/overview",
          )
        ).status(),
        403,
      );
      checks += 2;
    } else {
      assert.equal(
        (
          await ctx.request.get(
            origin + "/api/v1/administration/internal/overview",
          )
        ).status(),
        403,
      );
      checks++;
      await p.goto(origin + "/admin/products?view=invitations");
      await p
        .getByRole("button", { name: "Invite Main Owner", exact: true })
        .click();
      let d = p.getByRole("dialog");
      await d.getByLabel("Name", { exact: true }).fill("Browser Pending Owner");
      await d
        .getByLabel("Contact Email", { exact: true })
        .fill("browser-owner-" + Date.now() + "@example.invalid");
      await d
        .getByLabel("Reason", { exact: true })
        .fill("Isolated browser invitation");
      await d.getByRole("button", { name: "Confirm action" }).click();
      await d.waitFor({ state: "hidden" });
      await p
        .getByText("Browser Pending Owner", { exact: true })
        .first()
        .waitFor();
      checks++;
      const row = p
        .getByRole("row")
        .filter({ hasText: "Browser Pending Owner" })
        .first();
      await row.getByRole("button", { name: "Resend", exact: true }).click();
      d = p.getByRole("dialog");
      await d.getByLabel("Reason").fill("Replace browser invitation");
      await d.getByRole("button", { name: "Confirm action" }).click();
      await d.waitFor({ state: "hidden" });
      checks++;
      await row.getByRole("button", { name: "Revoke", exact: true }).click();
      d = p.getByRole("dialog");
      await d.getByLabel("Reason").fill("Cancel browser invitation");
      await d.getByRole("button", { name: "Confirm action" }).click();
      await d.waitFor({ state: "hidden" });
      checks++;
      await p.goto(
        origin +
          "/admin/products?view=subscribers&record=" +
          accounts.staff.userId,
      );
      await p.getByText("Administrative history", { exact: true }).waitFor();
      await mutateDialog(p, "Suspend account", "Browser suspension");
      checks++;
      await mutateDialog(p, "Restore account", "Browser restoration");
      checks++;
      await mutateDialog(
        p,
        "Revoke subscriber sessions",
        "Browser account devices",
      );
      checks++;
      await p.goto(
        origin +
          "/admin/products?view=businesses&record=" +
          accounts.main_owner.businessId,
      );
      await p.getByText("Administrative history", { exact: true }).waitFor();
      await mutateDialog(p, "Suspend business", "Browser business containment");
      await mutateDialog(p, "Restore business", "Browser business restoration");
      checks += 2;
      await p.goto(origin + "/admin/products?view=catalogue");
      await p
        .getByRole("button", { name: "Edit catalogue metadata" })
        .first()
        .click();
      d = p.getByRole("dialog");
      await d.getByLabel("Reason").fill("Browser catalogue metadata");
      await d.getByRole("button", { name: "Confirm action" }).click();
      await d.waitFor({ state: "hidden" });
      checks++;
      await p.goto(origin + "/admin/products?view=legacy");
      await p.getByRole("button", { name: "Record review" }).first().click();
      d = p.getByRole("dialog");
      await d.getByLabel("Status", { exact: true }).selectOption("quarantined");
      await d.getByLabel("Reason").fill("Browser quarantine; no grant");
      await d.getByRole("button", { name: "Confirm action" }).click();
      await d.waitFor({ state: "hidden" });
      checks++;
      await p.goto(origin + "/admin/products?view=notifications");
      await p.getByRole("button", { name: "Mark all as read" }).click();
      checks++;
    }
    await p.goto(origin + "/admin/" + family + "?view=profile");
    await p.getByLabel("Contact phone").fill("0000000000");
    await p.getByRole("button", { name: "Save profile" }).click();
    await p
      .getByRole("status")
      .filter({ hasText: "Profile updated" })
      .waitFor();
    checks++;
    assert.equal(
      (
        await post(
          ctx,
          "/administration/subscribers/" + accounts.staff.userId + "/status",
          { action: "suspend", reason: "CSRF test" },
        )
      ).status(),
      family === "products" ? 200 : 403,
    );
    if (family === "products")
      await post(
        ctx,
        "/administration/subscribers/" + accounts.staff.userId + "/status",
        { action: "restore", reason: "Restore CSRF test account" },
      );
    assert.equal(
      (
        await ctx.request.post(origin + "/api/v1/administration/profile", {
          data: { name: "Blocked", phone: "" },
        })
      ).status(),
      403,
    );
    checks++;
    await post(ctx, "/auth/logout", {});
    assert.equal(
      (
        await ctx.request.get(origin + "/api/v1/administration/bootstrap")
      ).status(),
      401,
    );
    await ctx.close();
    checks++;
  }
  for (const role of ["main_owner", "co_owner", "manager", "staff"]) {
    const ctx = await b.newContext();
    const p = await ctx.newPage();
    await login(ctx, p, role);
    assert.equal(
      (
        await ctx.request.get(origin + "/api/v1/administration/bootstrap")
      ).status(),
      403,
    );
    checks++;
    await ctx.close();
  }
  assert.deepEqual(errors, []);
  console.log(
    `Passed ${checks} real administrative browser/security/responsive assertions. Screenshots stored privately. No owner database fixtures used.`,
  );
} catch (e) {
  console.error(
    "Administrative browser failed after " +
      checks +
      " checks: " +
      e.name +
      (typeof e.actual === "number"
        ? " actual status " + e.actual + " expected " + e.expected
        : ""),
  );
  process.exitCode = 1;
} finally {
  await writeFile(
    join(root, "phase2-browser-accounts.json"),
    JSON.stringify(accounts, null, 2),
  );
  await b.close();
}
