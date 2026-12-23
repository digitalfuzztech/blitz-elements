// Node-only implementation; import from server entry or CLI, never UI modules.
import { readFileSync } from "node:fs";
import { primaryDevelopmentAuthorized } from "./development-policy.ts";

export type Environment = Record<string, string | undefined>;
export function configuration(env: Environment = process.env) {
  const fail = (): never => {
    throw new Error("Server configuration unavailable.");
  };
  const required = (key: string): string => env[key] || fail();
  const mode = env["APP_ENV"] ?? "production";
  if (!["production", "development", "test"].includes(mode)) fail();
  const production = mode === "production";
  if (
    env["BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED"] !== undefined &&
    env["BLITZ_DEVELOPMENT_CHECKOUT_AUTHORIZED"] !== "0" &&
    !primaryDevelopmentAuthorized(env)
  )
    fail();
  if (
    production &&
    env["BLITZ_PHASE3_MOCK_ENABLED"] !== undefined &&
    env["BLITZ_PHASE3_MOCK_ENABLED"] !== "0"
  )
    fail();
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
      fail();
  }
  const origin = new URL(required("APP_URL"));
  if (
    origin.username ||
    origin.password ||
    origin.search ||
    origin.hash ||
    origin.pathname !== "/" ||
    !["http:", "https:"].includes(origin.protocol) ||
    (production && origin.protocol !== "https:")
  )
    fail();
  const timezone = env["APP_TIMEZONE"] ?? "UTC";
  try {
    new Intl.DateTimeFormat("en", { timeZone: timezone });
  } catch {
    fail();
  }
  if (
    env["DB_NAME"] &&
    env["DB_DATABASE"] &&
    env["DB_NAME"] !== env["DB_DATABASE"]
  )
    fail();
  let host = env["DB_HOST"] ?? "127.0.0.1";
  let port = env["DB_PORT"] ?? "3306";
  let database = env["DB_NAME"] ?? env["DB_DATABASE"] ?? "";
  let user = env["DB_USERNAME"] ?? "";
  let password = env["DB_PASSWORD"] ?? "";
  if (env["DATABASE_URL"]) {
    const url = new URL(env["DATABASE_URL"]);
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
  if (
    !host ||
    !database ||
    !user ||
    [...(host + database)].some(
      (character) => character.charCodeAt(0) <= 32 || character === ";",
    ) ||
    !/^\d+$/.test(port) ||
    +port < 1 ||
    +port > 65535
  )
    fail();
  const localXampp =
    mode === "development" &&
    env["BLITZ_FOUNDATION_LOCAL"] === "1" &&
    env["FOUNDATION_LOCAL_XAMPP"] === "1" &&
    process.platform === "win32" &&
    origin.origin === "http://localhost:3001" &&
    host === "127.0.0.1" &&
    port === "3306" &&
    database === "blitz-new-dev-testing" &&
    user === "root" &&
    password === "";
  if (
    (production && user.toLowerCase() === "root") ||
    (!password && !localXampp)
  )
    fail();
  const key = env["MFA_ENCRYPTION_KEY"] ?? "";
  if (
    production &&
    (!/^[A-Za-z0-9+/]{43}=$/.test(key) ||
      Buffer.from(key, "base64").length !== 32)
  )
    fail();
  if (
    production &&
    (env["MAIL_TRANSPORT"] !== "smtp" || env["MAIL_SENDER_CONFIRMED"] !== "1")
  )
    fail();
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
      fail();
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
    localXampp,
    isolatedMigrationTest: false,
    developmentCheckout: primaryDevelopmentAuthorized(env) && localXampp,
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
