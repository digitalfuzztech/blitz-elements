import type { Environment } from "./config.ts";
export const loopbackHost = (host: string) =>
  ["localhost", "127.0.0.1", "::1", "[::1]"].includes(host);
export function primaryDevelopmentAuthorized(env: Environment = process.env) {
  return (
    env["APP_ENV"] === "development" &&
    env["CHECKOUT_ENABLED"] === "1" &&
    env["PAYMENT_PROVIDER"] === "mock"
  );
}
