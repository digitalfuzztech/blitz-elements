import { existsSync, readFileSync } from "node:fs";
import { resolve, join } from "node:path";
import { homedir } from "node:os";
import { parseEnv } from "node:util";
const loaded = new WeakSet();
export const publicEnvironmentKeys = Object.freeze(["PUBLIC_SITE_URL"]);
export function loadEnvironment({
  target = process.env,
  root = process.cwd(),
} = {}) {
  if (loaded.has(target)) return target;
  if (target.APP_ENV === "test") {
    if (target.TEST_ENV_FILE) {
      const text = readFileSync(resolve(target.TEST_ENV_FILE), "utf8").replace(
        /^\uFEFF/,
        "",
      );
      const values = target.TEST_ENV_FILE.endsWith(".json")
        ? JSON.parse(text)
        : parseEnv(text);
      if (values.APP_ENV !== "test" || values.MAIL_TRANSPORT !== "spool")
        throw Error(
          "TEST_ENV_FILE requires APP_ENV=test and MAIL_TRANSPORT=spool.",
        );
      const testOverrides = Object.fromEntries(
        Object.entries(target).filter(([key]) =>
          /^(TRUST_|SESSION_|REMEMBER_|ADMIN_REMEMBER_)/.test(key),
        ),
      );
      for (const key of Object.keys(target))
        if (
          /^(APP_|DB_|DATABASE_URL$|MAIL_|MFA_|CHECKOUT_|PAYMENT_|KHALTI_|WHATSAPP_|TRUST_|SESSION_|REMEMBER_|ADMIN_REMEMBER_|INTERNAL_ADMIN_|PRODUCTS_ADMIN_)/.test(
            key,
          )
        )
          delete target[key];
      Object.assign(target, values, testOverrides);
    }
    if (target.MAIL_TRANSPORT && target.MAIL_TRANSPORT !== "spool")
      throw Error("APP_ENV=test prohibits external mail transport.");
  } else if (target.APP_ENV !== "production") {
    const path = resolve(root, ".env");
    if (existsSync(path)) {
      const values = parseEnv(
        readFileSync(path, "utf8").replace(/^\uFEFF/, ""),
      );
      for (const [key, value] of Object.entries(values))
        if (target[key] === undefined) target[key] = value;
    }
  }
  for (const key of Object.keys(target))
    if (
      (key.startsWith("VITE_") || key.startsWith("PUBLIC_")) &&
      !publicEnvironmentKeys.includes(key)
    )
      throw Error("Unsupported public environment setting: " + key);
  if (!target.MAIL_SPOOL_PATH)
    target.MAIL_SPOOL_PATH = join(homedir(), ".blitz", "mail");
  loaded.add(target);
  return target;
}
