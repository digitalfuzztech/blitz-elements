import { writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";
const dir = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase24/fonts",
);
await mkdir(dir, { recursive: true });
const url =
  "https://fonts.googleapis.com/css2?family=Inter:wght@400..700&family=Space+Grotesk:wght@400..700&display=swap";
const css = await (
  await fetch(url, {
    headers: {
      "User-Agent":
        "Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0.0.0 Safari/537.36",
    },
  })
).text();
await writeFile(join(dir, "original.css"), css);
const blocks = css.split("/* latin */").slice(1);
let index = 0;
for (const block of blocks) {
  const part = block.split("}")[0],
    family = part.match(/font-family: '([^']+)'/)[1],
    remote = part.match(/url\(([^)]+)\)/)[1];
  const name =
    family === "Inter"
      ? "inter-latin-variable.woff2"
      : "space-grotesk-latin-variable.woff2";
  const bytes = Buffer.from(await (await fetch(remote)).arrayBuffer());
  await writeFile(join(dir, name), bytes);
  console.log(JSON.stringify({ family, bytes: bytes.length, file: name }));
  index++;
}
if (index !== 2) throw Error("Expected two official Latin variable faces");
for (const [folder, name] of [
  ["inter", "Inter-OFL.txt"],
  ["spacegrotesk", "Space-Grotesk-OFL.txt"],
]) {
  const r = await fetch(
    "https://raw.githubusercontent.com/google/fonts/main/ofl/" +
      folder +
      "/OFL.txt",
  );
  if (!r.ok) throw Error("License unavailable");
  await writeFile(join(dir, name), await r.text());
}
console.log(
  "Original approved font families and licenses prepared privately; no application files changed yet.",
);
