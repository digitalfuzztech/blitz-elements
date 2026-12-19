import { isIP } from "node:net";
import { ApiError } from "./http.ts";
import type { configuration, Environment } from "./config.ts";
import {
  nodeTransport,
  rawHeader,
  unixProxyProof,
  proxyDiagnostic,
  normalizeIp,
} from "./proxy-transport.ts";

export function requestSecurity(
  request: Request,
  config: ReturnType<typeof configuration>,
  env: Environment = process.env,
) {
  const transport = nodeTransport(request),
    proof = unixProxyProof(transport, env);
  const canonical = new URL(config.origin);
  // HTTPS test/development origins receive the same transport enforcement.
  const required = config.production || canonical.protocol === "https:";
  let decision = "rejected",
    trust = "none";
  try {
    const trusted = (env["TRUSTED_PROXY_IPS"] ?? "")
      .split(",")
      .map((value) => value.trim())
      .filter(Boolean)
      .map((value) => {
        if (!isIP(value))
          throw new ApiError(
            503,
            "proxy_configuration_unavailable",
            "Trusted proxy configuration unavailable.",
          );
        return normalizeIp(value);
      });
    const single = (name: string) => {
      const field = rawHeader(transport.node, name);
      if (field.duplicate)
        throw new ApiError(
          400,
          "invalid_proxy_headers",
          "Invalid proxy headers.",
        );
      return field.value;
    };
    let secure = transport.node
      ? transport.tls
      : !required && new URL(request.url).protocol === "https:";
    let host = transport.node ? single("host") : new URL(request.url).host;
    let clientIp = transport.peer || "unknown";
    const tcp = !!transport.peer && trusted.includes(transport.peer);
    if (tcp || proof.trusted) {
      trust = tcp ? "tcp" : "unix";
      const protocol = single("x-forwarded-proto");
      if (protocol !== undefined) {
        if (!["http", "https"].includes(protocol))
          throw new ApiError(
            400,
            "invalid_proxy_headers",
            "Invalid proxy headers.",
          );
        secure = protocol === "https";
      } else if (proof.trusted)
        throw new ApiError(
          400,
          "invalid_proxy_headers",
          "Invalid proxy headers.",
        );
      const forwardedHost = single("x-forwarded-host");
      if (forwardedHost !== undefined) {
        if (forwardedHost !== canonical.host)
          throw new ApiError(
            421,
            "origin_mismatch",
            "Application origin mismatch.",
          );
        host = forwardedHost;
      }
      if (proof.trusted) {
        const value = single(proof.header!);
        if (
          !value ||
          !isIP(value) ||
          ["0.0.0.0", "::"].includes(normalizeIp(value))
        )
          throw new ApiError(
            503,
            "client_ip_unavailable",
            "Verified client address unavailable.",
          );
        clientIp = normalizeIp(value);
      } else {
        const value = single("x-forwarded-for");
        if (value !== undefined) {
          const chain = value.split(",").map((value) => value.trim());
          if (
            value.length > 4096 ||
            chain.length > 32 ||
            chain.some((value) => !isIP(value))
          )
            throw new ApiError(
              400,
              "invalid_proxy_headers",
              "Invalid proxy headers.",
            );
          const client = chain
            .reverse()
            .map(normalizeIp)
            .find((ip) => !trusted.includes(ip));
          if (client && !["0.0.0.0", "::"].includes(client)) clientIp = client;
          else if (required)
            throw new ApiError(
              503,
              "client_ip_unavailable",
              "Verified client address unavailable.",
            );
        } else if (required)
          throw new ApiError(
            503,
            "client_ip_unavailable",
            "Verified client address unavailable.",
          );
      }
    }
    if (required) {
      if (!transport.node || (!transport.peer && !proof.trusted))
        throw new ApiError(
          503,
          "peer_unavailable",
          "Verified request transport unavailable.",
        );
      if (!secure)
        throw new ApiError(503, "https_required", "HTTPS is required.");
      if (host !== canonical.host)
        throw new ApiError(
          421,
          "origin_mismatch",
          "Application origin mismatch.",
        );
    }
    decision = "accepted";
    return { clientIp, secure };
  } catch (error) {
    decision = error instanceof ApiError ? error.code : "rejected";
    throw error;
  } finally {
    proxyDiagnostic(
      request,
      config.origin,
      transport,
      proof,
      env,
      decision,
      trust,
    );
  }
}
