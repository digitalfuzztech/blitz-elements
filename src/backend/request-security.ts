import { isIP } from "node:net";
import type { IncomingMessage } from "node:http";
import { ApiError } from "./http.ts";
import type { configuration, Environment } from "./config.ts";
export function requestSecurity(
  request: Request,
  config: ReturnType<typeof configuration>,
  env: Environment = process.env,
) {
  const normalize = (value: string) =>
    value.startsWith("::ffff:") && isIP(value.slice(7)) === 4
      ? value.slice(7)
      : value;
  const trusted = (env["TRUSTED_PROXY_IPS"] ?? "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((value) => {
      if (!isIP(value))
        throw new ApiError(
          503,
          "proxy_configuration_unavailable",
          "Trusted proxy configuration unavailable.",
        );
      return normalize(value);
    });
  const node = (
    request as Request & { runtime?: { node?: { req?: IncomingMessage } } }
  ).runtime?.node?.req;
  const peer = normalize(node?.socket.remoteAddress ?? "");
  let clientIp = peer || "unknown";
  const url = new URL(request.url);
  let secure = url.protocol === "https:";
  if (peer && trusted.includes(peer)) {
    const protocol = request.headers.get("x-forwarded-proto");
    if (protocol !== null) {
      if (!["http", "https"].includes(protocol))
        throw new ApiError(
          400,
          "invalid_proxy_headers",
          "Invalid proxy headers.",
        );
      secure = protocol === "https";
    }
    const forwarded = request.headers.get("x-forwarded-for");
    if (forwarded) {
      if (forwarded.length > 4096)
        throw new ApiError(
          400,
          "invalid_proxy_headers",
          "Invalid proxy headers.",
        );
      const chain = forwarded.split(",").map((s) => s.trim());
      if (chain.length > 32 || chain.some((ip) => !isIP(ip)))
        throw new ApiError(
          400,
          "invalid_proxy_headers",
          "Invalid proxy headers.",
        );
      for (const ip of chain.reverse().map(normalize)) {
        clientIp = ip;
        if (!trusted.includes(ip)) break;
      }
    }
    const host = request.headers.get("x-forwarded-host");
    if (host !== null) {
      if (host !== new URL(config.origin).host)
        throw new ApiError(
          421,
          "origin_mismatch",
          "Application origin mismatch.",
        );
      url.host = host;
    }
  }
  if (config.production) {
    if (!secure)
      throw new ApiError(503, "https_required", "HTTPS is required.");
    if (!peer)
      throw new ApiError(503, "peer_unavailable", "Request peer unavailable.");
    if (url.host !== new URL(config.origin).host)
      throw new ApiError(
        421,
        "origin_mismatch",
        "Application origin mismatch.",
      );
  }
  return { clientIp, secure };
}
