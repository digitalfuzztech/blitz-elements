import { chromium } from "playwright";
import { join } from "node:path";
const b = await chromium.launch();
const c = await b.newContext();
const p = await c.newPage();
const root = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase22-screenshots",
);
for (const width of [1440, 390]) {
  await p.setViewportSize({ width, height: 900 });
  for (const [path, name, button] of [
    ["login", "login", "Sign In"],
    ["forgot-password", "forgot-password", "Send recovery link"],
  ]) {
    await p.goto("http://localhost:3002/" + path);
    await p.getByRole("button", { name: button, exact: true }).waitFor();
    await p.locator("#blitz-app-loader").waitFor({ state: "hidden" });
    await p.screenshot({
      path: join(root, name + "-" + width + ".png"),
      fullPage: true,
      animations: "disabled",
    });
  }
}
await b.close();
console.log(
  "Captured ready-state empty authentication forms without secret masks covering eye controls.",
);
