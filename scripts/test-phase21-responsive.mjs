import { execFileSync } from "node:child_process";
import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
const origin = "http://localhost:3002";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation");
const users = JSON.parse(
  await readFile(join(root, "phase21-browser-accounts.json"), "utf8"),
);
const b = await chromium.launch();
let n = 0;
try {
  const c = await b.newContext();
  const p = await c.newPage();
  const u = users.products_admin;
  await p.goto(origin + "/login");
  await p.getByLabel("Email or Business Login ID").fill(u.identifier);
  await p.getByLabel("Password", { exact: true }).fill(u.password);
  await p.getByRole("button", { name: "Sign In", exact: true }).click();
  await p.waitForURL("**/security/verify");
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
    await p.setViewportSize({ width, height: 900 });
    if (
      !(await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ))
    )
      throw Error("MFA overflow");
    n++;
  }
  await p.setViewportSize({ width: 390, height: 900 });
  await p.screenshot({
    path: join(root, "phase21-screenshots/mfa-mobile.png"),
    fullPage: true,
  });
  const factor = execFileSync(
    "php",
    [
      "backend/tests/phase21-factor.php",
      "--isolated-data-approved",
      "products_admin",
    ],
    { encoding: "utf8" },
  ).trim();
  await p.getByLabel("Authenticator code", { exact: true }).fill(factor);
  await p.getByLabel("Trust this device for 7 days").check();
  await p.getByRole("button", { name: "Verify second factor" }).click();
  await p.waitForURL("**/admin/products");
  await p.goto(origin + "/account/security");
  await p
    .getByRole("heading", { name: "Trusted Devices", exact: true })
    .waitFor();
  for (const width of [1920, 1440, 1280, 1024, 768, 430, 390, 360]) {
    await p.setViewportSize({ width, height: 900 });
    if (
      !(await p.evaluate(
        () => document.documentElement.scrollWidth <= innerWidth,
      ))
    )
      throw Error("Security/device overflow");
    n++;
  }
  await p.setViewportSize({ width: 1440, height: 900 });
  await p.locator("#trusted-devices").screenshot({
    path: join(root, "phase21-screenshots/trusted-devices-desktop.png"),
  });
  await p.setViewportSize({ width: 390, height: 900 });
  await p.screenshot({
    path: join(root, "phase21-screenshots/trusted-devices-mobile.png"),
    fullPage: true,
    mask: [p.locator("input")],
  });
  console.log(
    `Passed ${n} additional MFA and Security/Trusted Devices responsive viewport checks.`,
  );
} finally {
  await b.close();
}
