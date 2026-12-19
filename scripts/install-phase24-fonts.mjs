import { readFile, writeFile, mkdir, copyFile } from "node:fs/promises";
import { createHash } from "node:crypto";
import { join } from "node:path";
const dir = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase24/fonts",
);
await mkdir("public/fonts", { recursive: true });
let css = "";
for (const [family, name] of [
  ["Inter", "inter"],
  ["Space Grotesk", "space-grotesk"],
]) {
  const bytes = await readFile(join(dir, name + "-latin-variable.woff2"));
  const file =
    name +
    "-latin-" +
    createHash("sha256").update(bytes).digest("hex").slice(0, 12) +
    ".woff2";
  await writeFile("public/fonts/" + file, bytes);
  css += `@font-face{font-family:'${family}';font-style:normal;font-weight:400 700;font-display:swap;src:url('/fonts/${file}') format('woff2');unicode-range:U+0000-00FF,U+0131,U+0152-0153,U+02BB-02BC,U+02C6,U+02DA,U+02DC,U+0304,U+0308,U+0329,U+2000-206F,U+20AC,U+2122,U+2191,U+2193,U+2212,U+2215,U+FEFF,U+FFFD;}\n`;
  await copyFile(
    join(dir, name === "inter" ? "Inter-OFL.txt" : "Space-Grotesk-OFL.txt"),
    "public/fonts/" +
      (name === "inter" ? "Inter-OFL.txt" : "Space-Grotesk-OFL.txt"),
  );
}
await writeFile("src/brand-fonts.css", css);
