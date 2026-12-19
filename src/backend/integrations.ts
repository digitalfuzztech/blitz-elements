import { createHmac, timingSafeEqual } from "node:crypto";
import { ApiError } from "./http.ts";
import type { Environment } from "./config.ts";
export function verifyWhatsAppSignature(
  body: string,
  signature: string,
  secret: string,
) {
  const expected =
    "sha256=" + createHmac("sha256", secret).update(body).digest("hex");
  return (
    !!secret &&
    Buffer.byteLength(signature) === Buffer.byteLength(expected) &&
    timingSafeEqual(Buffer.from(signature), Buffer.from(expected))
  );
}
export function whatsAppChallenge(params: URLSearchParams, secret: string) {
  if (
    !secret ||
    params.get("hub_mode") !== "subscribe" ||
    Buffer.byteLength(params.get("hub_verify_token") ?? "") !==
      Buffer.byteLength(secret) ||
    !timingSafeEqual(
      Buffer.from(params.get("hub_verify_token") ?? ""),
      Buffer.from(secret),
    )
  )
    throw new ApiError(403, "invalid_webhook", "Webhook verification failed.");
  return (params.get("hub_challenge") ?? "").slice(0, 100);
}
export function whatsAppWebhook(
  body: string,
  signature: string,
  secret: string,
): never {
  if (Buffer.byteLength(body) > 65536)
    throw new ApiError(413, "body_too_large", "Webhook is too large.");
  if (!verifyWhatsAppSignature(body, signature, secret))
    throw new ApiError(403, "invalid_webhook", "Webhook signature is invalid.");
  throw new ApiError(
    503,
    "messaging_unavailable",
    "Message processing is not enabled.",
  );
}
// Provider foundation only: not imported by any public route.
export function khalti(env: Environment = process.env) {
  const request = async (
    path: string,
    data: object,
  ): Promise<Record<string, unknown>> => {
    if (
      env["PAYMENT_PROVIDER"] !== "khalti" ||
      !["sandbox", "live"].includes(env["KHALTI_MODE"] ?? "") ||
      !env["KHALTI_SECRET_KEY"]
    )
      throw new ApiError(
        503,
        "payments_unavailable",
        "Payments are not configured.",
      );
    try {
      const response = await fetch(
        (env["KHALTI_MODE"] === "live"
          ? "https://khalti.com/api/v2/"
          : "https://dev.khalti.com/api/v2/") + path,
        {
          method: "POST",
          redirect: "error",
          signal: AbortSignal.timeout(20000),
          headers: {
            "Content-Type": "application/json",
            Authorization: "Key " + env["KHALTI_SECRET_KEY"],
          },
          body: JSON.stringify(data),
        },
      );
      if (!response.ok) throw Error();
      const reader = response.body?.getReader();
      if (!reader) throw Error();
      const chunks: Uint8Array[] = [];
      let size = 0;
      try {
        for (;;) {
          const item = await reader.read();
          if (item.done) break;
          size += item.value.length;
          if (size > 65536) {
            await reader.cancel();
            throw Error();
          }
          chunks.push(item.value);
        }
      } finally {
        reader.releaseLock();
      }
      const value: unknown = JSON.parse(Buffer.concat(chunks).toString("utf8"));
      if (!value || typeof value !== "object" || Array.isArray(value))
        throw Error();
      return value as Record<string, unknown>;
    } catch {
      throw new ApiError(
        502,
        "payment_provider_error",
        "Payment provider is temporarily unavailable.",
      );
    }
  };
  return {
    lookup: (reference: string) =>
      request("epayment/lookup/", { pidx: reference }),
    initiate: async (order: Record<string, unknown>) => {
      if (order["currency"] !== "NPR")
        throw new ApiError(
          422,
          "unsupported_currency",
          "Khalti checkout requires an NPR plan.",
        );
      const origin = env["APP_URL"];
      if (!origin)
        throw new ApiError(
          503,
          "configuration_unavailable",
          "Application origin unavailable.",
        );
      const result = await request("epayment/initiate/", {
        return_url: origin.replace(/\/$/, "") + "/portal",
        website_url: origin,
        amount: Number(order["amount_minor"]),
        purchase_order_id: String(order["id"]),
        purchase_order_name: "Blitz Elements " + String(order["product_code"]),
      });
      const url =
        typeof result["payment_url"] === "string"
          ? new URL(result["payment_url"])
          : null;
      if (
        typeof result["pidx"] !== "string" ||
        !url ||
        url.protocol !== "https:" ||
        !["pay.khalti.com", "test-pay.khalti.com"].includes(url.hostname)
      )
        throw new ApiError(
          502,
          "payment_provider_error",
          "Invalid checkout response.",
        );
      return { reference: result["pidx"], url: url.href };
    },
  };
}
