import { createHash } from "node:crypto";
type CookieEnvironment = {
  production: boolean;
  origin: string;
  database: string;
};
export function browserCookieName(config: CookieEnvironment) {
  return config.production
    ? "__Host-blitz_node_session"
    : "blitz_node_" +
        createHash("sha256")
          .update(config.origin + "|" + config.database)
          .digest("hex")
          .slice(0, 16);
}
export function browserCookie(
  config: CookieEnvironment,
  token: string,
  expiry?: number,
) {
  if (!/^[a-f0-9]{64}$/.test(token)) throw Error("Invalid session credential.");
  return `${browserCookieName(config)}=${token}; Path=/; HttpOnly; SameSite=Lax${config.production ? "; Secure" : ""}${expiry !== undefined ? `; Max-Age=${Math.max(0, expiry - Math.floor(Date.now() / 1000))}` : ""}`;
}
