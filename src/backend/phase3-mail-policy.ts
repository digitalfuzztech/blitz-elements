import type { Environment } from "./config.ts";
// Transport selection applies to every intended transactional recipient; tests cannot select SMTP.
export function scopedDevelopmentMail(env: Environment = process.env) {
  return env["APP_ENV"] !== "production";
}
export function phase3MailMode(
  env: Environment = process.env,
): "spool" | "smtp" | null {
  if (env["MAIL_TRANSPORT"] === "spool") return "spool";
  if (env["APP_ENV"] === "test") return null;
  if (
    env["MAIL_TRANSPORT"] !== "smtp" ||
    env["MAIL_SENDER_CONFIRMED"] !== "1" ||
    !env["MAIL_HOST"] ||
    !env["MAIL_USERNAME"] ||
    !env["MAIL_PASSWORD"] ||
    !env["MAIL_FROM"]
  )
    return null;
  if (!(
    (env["MAIL_PORT"] === "465" && env["MAIL_ENCRYPTION"] === "ssl") ||
    (env["MAIL_PORT"] === "587" && env["MAIL_ENCRYPTION"] === "tls")
  ))
    return null;
  return "smtp";
}
export function phase3RecipientAllowed(
  to: string,
  env: Environment = process.env,
) {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(to) && phase3MailMode(env) !== null;
}
export function developmentDeliveryTransport(
  to: string,
  env: Environment = process.env,
) {
  return phase3RecipientAllowed(to, env) ? phase3MailMode(env) : null;
}
