import { chromium } from "playwright";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const root = join(process.env.LOCALAPPDATA, "BlitzElements/foundation/phase24");
await mkdir(root, { recursive: true });
const b = await chromium.launch();
const results = [];
try {
  for (const port of [3000, 3001, 8080, 8081, 8083]) {
    const c = await b.newContext();
    const p = await c.newPage();
    try {
      const origin = "http://localhost:" + port;
      const load = await p.goto(origin + "/login", { timeout: 30000 });
      const stateR = await c.request.get(origin + "/api/v1/auth/session");
      let state;
      try {
        state = await stateR.json();
      } catch {}
      let submit = null;
      if (state?.csrfToken) {
        const r = await c.request.post(origin + "/api/v1/auth/login", {
          headers: { Origin: origin, "X-CSRF-Token": state.csrfToken },
          data: {
            identifier: "phase24-unknown@example.invalid",
            password: "not-a-real-account-password",
          },
        });
        const data = await r.json().catch(() => ({}));
        submit = {
          status: r.status(),
          code: data.error?.code,
          message: data.error?.message,
        };
      }
      results.push({
        port,
        url: p.url(),
        documentStatus: load?.status(),
        sessionStatus: stateR.status(),
        stage: state?.stage,
        cookies: (await c.cookies()).map((x) => ({
          name: x.name,
          path: x.path,
          httpOnly: x.httpOnly,
          secure: x.secure,
          sameSite: x.sameSite,
        })),
        submit,
      });
      if (port === 8080 || port === 8081) {
        await p
          .getByLabel("Email or Business Login ID")
          .fill("phase24-unknown@example.invalid");
        await p
          .getByLabel("Password", { exact: true })
          .fill("not-a-real-account-password");
        await p.getByRole("button", { name: "Sign In", exact: true }).click();
        await p
          .getByRole("status")
          .filter({ hasText: "Refresh the page" })
          .waitFor({ timeout: 10000 });
        await p.screenshot({
          path: join(root, "before-login-" + port + ".png"),
          mask: [p.locator("input")],
          fullPage: true,
        });
      }
    } catch (e) {
      results.push({ port, error: e.name });
    }
    await c.close();
  }
  console.log(JSON.stringify(results, null, 2));
  await writeFile(
    join(root, "before-port-audit.json"),
    JSON.stringify(results, null, 2),
  );
} finally {
  await b.close();
}
