import { existsSync, readFileSync, realpathSync } from "node:fs";
import { join, relative, isAbsolute } from "node:path";
import { parseEnv } from "node:util";
export function loadNativeEnvironment() {
  if (process.env.BLITZ_TEST_CONFIG_FILE) return;
  const fallback =
    process.platform === "win32" &&
    process.env.LOCALAPPDATA &&
    (!process.env.APP_ENV || process.env.APP_ENV === "development")
      ? join(process.env.LOCALAPPDATA, "BlitzElements", "native", "owner.json")
      : undefined;
  const selected =
    process.env.BLITZ_NATIVE_ENV_FILE ??
    (fallback && existsSync(fallback) ? fallback : undefined);
  if (!selected) return; // Production/operator process.env remains supported.
  if (!isAbsolute(selected))
    throw Error("Private native environment path must be absolute.");
  const path = realpathSync(selected),
    inside = relative(realpathSync(new URL("../", import.meta.url)), path);
  if (!inside.startsWith("..") && !isAbsolute(inside))
    throw Error("Native private configuration must be outside the project.");
  const source = readFileSync(path, "utf8");
  let values;
  try {
    values = path.endsWith(".json") ? JSON.parse(source) : parseEnv(source);
  } catch {
    throw Error("Invalid native private configuration.");
  }
  if (!values || typeof values !== "object" || Array.isArray(values))
    throw Error("Invalid native private configuration.");
  for (const [key, value] of Object.entries(values)) {
    if (
      !/^[A-Z][A-Z0-9_]*$/.test(key) ||
      key.startsWith("VITE_") ||
      typeof value !== "string"
    )
      throw Error("Invalid native environment field.");
    if (process.env[key] === undefined) process.env[key] = value;
  }
}
