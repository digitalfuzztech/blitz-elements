import { readFile, readdir } from "node:fs/promises";
import { existsSync } from "node:fs";
import { join } from "node:path";
import { parseEnv } from "node:util";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../", import.meta.url));
const file = join(root, ".env");
const values = {
  ...(existsSync(file) ? parseEnv(await readFile(file, "utf8")) : {}),
  ...process.env,
};
const secrets = Object.entries(values).filter(
  ([key, value]) =>
    /(?:PASSWORD|SECRET|ENCRYPTION_KEY|ACCESS_TOKEN)$/.test(key) &&
    typeof value === "string" &&
    value.length >= 8,
);
let checked = 0;
async function scan(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name);
    if (
      entry.name === ".env" ||
      entry.name.startsWith(".env.") ||
      entry.name === "owner.json"
    )
      throw Error("Private configuration file found in build output.");
    if (entry.isDirectory()) {
      await scan(path);
      continue;
    }
    if (!/\.(?:js|mjs|json|html|css|map|txt)$/.test(entry.name)) continue;
    const content = await readFile(path, "utf8");
    checked++;
    for (const [key, value] of secrets)
      if (content.includes(value))
        throw Error(
          "Build contains a configured secret for " +
            key +
            "; output must not be distributed.",
        );
  }
}
await scan(join(root, ".output"));
console.log(
  `Build secret scan passed for ${checked} files; no private environment files or configured secret values found.`,
);
