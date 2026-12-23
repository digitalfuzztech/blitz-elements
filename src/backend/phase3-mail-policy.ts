import type { Environment } from "./config.ts";
import {
  primaryDevelopmentAuthorized,
  phase3FixtureDatabases,
} from "./development-policy.ts";

export function scopedDevelopmentMail(env: Environment = process.env) {
  return (
    primaryDevelopmentAuthorized(env) ||
    (env["APP_ENV"] === "test" &&
      phase3FixtureDatabases.includes(env["DB_NAME"] ?? "") &&
      env["DB_HOST"] === "127.0.0.1" &&
      env["DB_PORT"] === "3306" &&
      env["BLITZ_PHASE3_TEST_AUTHORIZED"] === "1")
  );
}

export function phase3MailMode(
  env: Environment = process.env,
): "spool" | "smtp" | null {
  if (env["MAIL_TRANSPORT"] === "spool") return "spool";
  if (
    !scopedDevelopmentMail(env) ||
    env["DB_HOST"] !== "127.0.0.1" ||
    env["DB_PORT"] !== "3306" ||
    env["BLITZ_PHASE31_LIVE_SMTP_AUTHORIZED"] !== "1" ||
    env["MAIL_TRANSPORT"] !== "smtp" ||
    env["MAIL_HOST"] !== "smtp.hostinger.com" ||
    env["MAIL_PORT"] !== "465" ||
    env["MAIL_ENCRYPTION"] !== "ssl" ||
    env["MAIL_USERNAME"] !== "products@blitzelement.com" ||
    env["MAIL_FROM"] !== "registration@blitzelement.com" ||
    env["MAIL_REPLY_TO"] !== "products@blitzelement.com" ||
    env["MAIL_SENDER_CONFIRMED"] !== "1" ||
    !env["MAIL_PASSWORD"] ||
    !approvedRecipients(env).length
  )
    return null;
  try {
    if (
      !["localhost", "127.0.0.1"].includes(
        new URL(env["APP_URL"] ?? "").hostname,
      )
    )
      return null;
  } catch {
    return null;
  }
  return "smtp";
}
export function approvedRecipients(env: Environment = process.env): string[] {
  const values = (env["BLITZ_PHASE31_SMTP_RECIPIENTS"] ?? "")
    .split(",")
    .map((v) => v.trim().toLowerCase())
    .filter(Boolean);
  if (
    !values.length ||
    values.length > 10 ||
    values.some(
      (v) => !/^[a-z0-9.!#$%&'*+/=?^_`{|}~-]+@[a-z0-9.-]+\.[a-z]{2,}$/i.test(v),
    )
  )
    return [];
  return [...new Set(values)];
}
export function phase3RecipientAllowed(
  to: string,
  env: Environment = process.env,
) {
  const mode = phase3MailMode(env);
  return (
    mode === "spool" ||
    (mode === "smtp" && approvedRecipients(env).includes(to.toLowerCase()))
  );
}
// Delivery authorization is not identity or checkout eligibility. Never expand
// the SMTP allowlist from a customer request; capture unapproved local mail.
export function developmentDeliveryTransport(
  to: string,
  env: Environment = process.env,
) {
  const mode = phase3MailMode(env);
  if (
    mode === "smtp" &&
    scopedDevelopmentMail(env) &&
    !phase3RecipientAllowed(to, env)
  )
    return "spool";
  return phase3RecipientAllowed(to, env) ? mode : null;
}
