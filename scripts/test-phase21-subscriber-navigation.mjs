import { chromium } from "playwright";
import { readFile } from "node:fs/promises";
import { join } from "node:path";
import { createServer } from "node:http";
import assert from "node:assert/strict";
const origin = "http://localhost:3002";
const users = JSON.parse(
  await readFile(
    join(
      process.env.LOCALAPPDATA,
      "BlitzElements/foundation/phase2-browser-accounts.json",
    ),
    "utf8",
  ),
);
const b = await chromium.launch();
let n = 0;
const foreign = createServer((req, res) => {
  res.setHeader(
    "Set-Cookie",
    "PHPSESSID=unrelated-local-app; Path=/; HttpOnly; SameSite=Lax",
  );
  res.end("Other loopback application");
});
await new Promise((r) => foreign.listen(0, "127.0.0.1", r));
try {
  for (const role of ["main_owner", "co_owner", "manager", "staff"]) {
    const c = await b.newContext();
    const u = users[role];
    const s = await (
      await c.request.get(origin + "/api/v1/auth/session")
    ).json();
    let r = await c.request.post(origin + "/api/v1/auth/login", {
      headers: { Origin: origin, "X-CSRF-Token": s.csrfToken },
      data: { identifier: u.identifier, password: u.password },
    });
    assert.equal(r.status(), 200);
    const pending = await (
      await c.request.get(origin + "/api/v1/auth/session")
    ).json();
    r = await c.request.post(origin + "/api/v1/auth/mfa/verify", {
      headers: { Origin: origin, "X-CSRF-Token": pending.csrfToken },
      data: { code: u.recoveryCodes.shift() },
    });
    assert.equal(r.status(), 200);
    const dest = "/account/verify/" + role;
    const p = await c.newPage();
    await p.goto(origin + "/");
    await p
      .getByRole("link", { name: "Dashboard", exact: true })
      .first()
      .waitFor();
    assert.equal(
      await p
        .getByRole("link", { name: "Dashboard", exact: true })
        .first()
        .getAttribute("href"),
      dest,
    );
    n++;
    const cookie = (await c.cookies()).find((x) =>
      x.name.startsWith("blitz_dev_"),
    );
    await p.goto("http://localhost:" + foreign.address().port);
    assert.equal(
      (await c.cookies()).find((x) => x.name === cookie.name).value,
      cookie.value,
    );
    await p.goto(origin + "/login");
    await p.waitForURL("**" + dest);
    n++;
    await p.setViewportSize({ width: 390, height: 844 });
    await p.goto(origin + "/");
    await p.waitForFunction(
      () => !document.querySelector('[aria-label="Checking account session"]'),
    );
    const menu = p.getByRole("button", { name: /open menu/i });
    if (await menu.count()) await menu.click();
    else await p.getByRole("button", { name: /menu/i }).first().click();
    await p
      .getByRole("link", { name: "Dashboard", exact: true })
      .last()
      .waitFor({ state: "visible" });
    n++;
    await c.close();
  }
  console.log(
    `Passed ${n} subscriber public routing, mobile navigation and unrelated loopback cookie checks.`,
  );
} finally {
  await b.close();
  await new Promise((r) => foreign.close(r));
}
