import sharp from "sharp";
import { mkdir, writeFile } from "node:fs/promises";
import { join } from "node:path";
const out = join(
  process.env.LOCALAPPDATA,
  "BlitzElements/foundation/phase24/optimized",
);
await mkdir(out, { recursive: true });
const results = [];
for (const [name, path] of [
  ["blitz-icon", "public/portfolio/brand/blitz-new-logo-icon.png"],
  ["blitz-color", "src/assets/blitz-new-logo.png"],
  ["blitz-white", "src/assets/logo-white-main.png"],
]) {
  const r = await sharp(path)
    .resize({ width: 384, withoutEnlargement: true })
    .webp({ lossless: true, effort: 6 })
    .toFile(join(out, name + "-384.webp"));
  const m = await sharp(join(out, name + "-384.webp")).metadata();
  results.push({
    name,
    bytes: r.size,
    width: m.width,
    height: m.height,
    alpha: m.hasAlpha,
  });
}
await writeFile(join(out, "metadata.json"), JSON.stringify(results));
console.log(JSON.stringify(results));
