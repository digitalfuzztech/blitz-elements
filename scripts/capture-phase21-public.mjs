import { chromium } from "playwright";
import { join } from "node:path";
const b = await chromium.launch();
const c = await b.newContext();
const p = await c.newPage();
const root = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase21-screenshots",
);
for (const width of [1440, 390]) {
  await p.setViewportSize({ width, height: 900 });
  for (const [path, name, button] of [
    ["login", "login", "Sign In"],
    ["forgot-password", "forgot", "Send recovery link"],
  ]) {
    await p.goto("http://localhost:3002/" + path);
    await p.getByRole("button", { name: button, exact: true }).waitFor();
    await p.screenshot({
      path: join(root, name + "-" + width + ".png"),
      fullPage: true,
    });
  }
}
await b.close();
console.log("Ready-state desktop/mobile login and recovery captures replaced.");
