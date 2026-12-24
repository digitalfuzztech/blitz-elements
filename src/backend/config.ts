// Node-only implementation; import from server entry or CLI, never UI modules.
import { readFileSync } from "node:fs";
import { loopbackHost } from "./development-policy.ts";
import { loadEnvironment } from "./environment.mjs";

export type Environment = Record<string, string | undefined>;
export function configuration(env: Environment = process.env) {
  if (env === process.env) loadEnvironment();
  const fail = (setting = "APP_ENV/APP_URL/DB settings"): never => {
    throw new Error("Invalid or missing server setting: " + setting);
  };
  const required = (key: string): string => env[key] || fail(key);
  const mode = env["APP_ENV"] ?? "production";
  if (!["production", "development", "test"].includes(mode)) fail();
  const production = mode === "production";
  for (const [name, min, max] of [
    ["TRUST_ADMIN_DAYS", 0, 365],
    ["TRUST_SUBSCRIBER_DAYS", 0, 365],
    ["MAIL_MAX_ATTEMPTS", 1, 20],
    ["MAIL_RETRY_DELAY_SECONDS", 30, 3600],
    ["MAIL_TIMEOUT", 5, 120],
    ["SESSION_IDLE_SECONDS", 60, 31536000],
    ["SESSION_ABSOLUTE_SECONDS", 60, 31536000],
    ["REMEMBER_IDLE_SECONDS", 60, 31536000],
    ["REMEMBER_ABSOLUTE_SECONDS", 60, 31536000],
    ["ADMIN_REMEMBER_IDLE_SECONDS", 60, 31536000],
    ["ADMIN_REMEMBER_ABSOLUTE_SECONDS", 60, 31536000],
  ] as const) {
    const value = env[name];
    if (
      value !== undefined &&
      (!/^\d+$/.test(value) || Number(value) < min || Number(value) > max)
    )
      fail(name);
  }
  const parseUrl = (value: string, setting: string) => {
    try {
      return new URL(value);
    } catch {
      return fail(setting);
    }
  };
  const origin = parseUrl(required("APP_URL"), "APP_URL");
  if (
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/" ||
    !["http:", "https:"].includes(origin.protocol) ||
    (production && origin.protocol !== "https:")
  )
    fail("APP_URL");
  const timezone = env["APP_TIMEZONE"] ?? "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    fail("APP_TIMEZONE");
  }
  if (
    env["DB_NAME"] &&
    env["DB_DATABASE"] &&
    env["DB_NAME"] !== env["DB_DATABASE"]
  )
    fail("DB_NAME/DB_DATABASE (conflicting aliases)");
  let host = env["DB_HOST"] ?? "127.0.0.1";
  let port = env["DB_PORT"] ?? "3306";
  let database = env["DB_NAME"] ?? env["DB_DATABASE"] ?? "";
  let user = env["DB_USERNAME"] ?? "";
  let password = env["DB_PASSWORD"] ?? "";
  if (env["DATABASE_URL"]) {
    const url = parseUrl(env["DATABASE_URL"], "DATABASE_URL");
    if (url.protocol !== "mysql:" || url.search || url.hash) fail();
    const values = [
      url.hostname,
      url.port || "3306",
      decodeURIComponent(url.pathname.slice(1)),
      decodeURIComponent(url.username),
      decodeURIComponent(url.password),
    ];
    const keys = [
      "DB_HOST",
      "DB_PORT",
      "DB_NAME",
      "DB_USERNAME",
      "DB_PASSWORD",
    ];
    keys.forEach((key, index) => {
      if (env[key] !== undefined && env[key] !== values[index]) fail();
    });
    if (env["DB_DATABASE"] && env["DB_DATABASE"] !== values[2]) fail();
    [host, port, database, user, password] = values as [
      string,
      string,
      string,
      string,
      string,
    ];
  }
  if (!host) fail("DB_HOST");
  if (!database) fail("DB_NAME");
  if (!user) fail("DB_USERNAME");
  if (
    [...(host + database)].some(
      (character) => character.charCodeAt(0) <= 32 || character === ";",
    ) ||
    !/^\d+$/.test(port) ||
    +port < 1 ||
    +port > 65535
  )
    fail("DB_HOST/DB_NAME/DB_PORT");
  const localDevelopment =
    mode === "development" &&
    loopbackHost(origin.hostname) &&
    loopbackHost(host);
  if (mode === "development" && !loopbackHost(origin.hostname))
    fail("APP_URL (development requires loopback)");
  const allowEmpty = env["DB_ALLOW_EMPTY_PASSWORD"] === "1" && localDevelopment;
  if (
    (production && user.toLowerCase() === "root") ||
    (!password && !allowEmpty)
  )
    fail(
      "DB_PASSWORD (use a scoped account; development loopback exception requires DB_ALLOW_EMPTY_PASSWORD=1)",
    );
  const checkoutEnabled = env["CHECKOUT_ENABLED"] === "1";
  const paymentProvider = env["PAYMENT_PROVIDER"] ?? "disabled";
  if (!["disabled", "mock", "khalti"].includes(paymentProvider))
    fail("PAYMENT_PROVIDER");
  if (production && (paymentProvider === "mock" || checkoutEnabled))
    fail(
      "CHECKOUT_ENABLED/PAYMENT_PROVIDER (production checkout remains closed until real integration release)",
    );
  if (checkoutEnabled && paymentProvider !== "mock")
    fail("PAYMENT_PROVIDER (no released charging checkout adapter)");
  if (
    mode === "test" &&
    env["MAIL_TRANSPORT"] &&
    env["MAIL_TRANSPORT"] !== "spool"
  )
    fail("MAIL_TRANSPORT (tests require spool)");
  for (const name of [
    "CHECKOUT_ENABLED",
    "DB_ALLOW_EMPTY_PASSWORD",
    "MAIL_QUEUE_ENABLED",
    "MAIL_SENDER_CONFIRMED",
    "TRUST_ADMIN_ENABLED",
  ])
    if (env[name] !== undefined && !["0", "1"].includes(env[name]!)) fail(name);
  const key = env["MFA_ENCRYPTION_KEY"] ?? "";
  if (
    !/^[A-Za-z0-9+/]{43}=$/.test(key) ||
    Buffer.from(key, "base64").length !== 32
  )
    fail("MFA_ENCRYPTION_KEY (32-byte base64 key required)");
  if (!["smtp", "spool"].includes(env["MAIL_TRANSPORT"] ?? ""))
    fail("MAIL_TRANSPORT");
  if (env["MAIL_TRANSPORT"] === "smtp" && env["MAIL_SENDER_CONFIRMED"] !== "1")
    fail("MAIL_SENDER_CONFIRMED");
  if (env["MAIL_TRANSPORT"] === "smtp") {
    for (const name of [
      "MAIL_HOST",
      "MAIL_USERNAME",
      "MAIL_PASSWORD",
      "MAIL_FROM",
    ])
      required(name);
    if (!(
      (env["MAIL_PORT"] === "465" && env["MAIL_ENCRYPTION"] === "ssl") ||
      (env["MAIL_PORT"] === "587" && env["MAIL_ENCRYPTION"] === "tls")
    ))
      fail("MAIL_PORT/MAIL_ENCRYPTION (465/ssl or 587/tls required)");
  }
  const ssl = env["DB_TLS_CA"]
    ? { ca: readFileSync(env["DB_TLS_CA"]), rejectUnauthorized: true as const }
    : undefined;
  return {
    mode,
    production,
    origin: origin.origin,
    timezone,
    database,
    localDevelopment,
    isolatedTest: mode === "test",
    developmentCheckout:
      !production && checkoutEnabled && paymentProvider === "mock",
    checkoutEnabled,
    paymentProvider,
    mailQueueEnabled: env["MAIL_QUEUE_ENABLED"] === "1",
    environment: Object.freeze({ ...env }),
    connection: {
      host,
      port: +port,
      database,
      user,
      password,
      ...(ssl ? { ssl } : {}),
    },
  };
}
