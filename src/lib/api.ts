import { readAuthenticationSession } from "./auth-session.ts";
import type { AccessContext } from "./route-access";

export type SessionData = {
  access: AccessContext;
  user: { id: string; name: string; email: string } | null;
  csrfToken: string;
  available: boolean;
};
export class ApiError extends Error {
  public status: number;
  public code: string;
  public fields: Record<string, string>;
  constructor(
    status: number,
    code: string,
    message: string,
    fields: Record<string, string> = {},
  ) {
    super(message);
    this.status = status;
    this.code = code;
    this.fields = fields;
  }
}
declare global {
  interface Window {
    BLITZ_API_BASE_PATH?: string;
  }
}
export function apiBase() {
  const path =
    typeof window === "undefined"
      ? "/api/v1"
      : (window.BLITZ_API_BASE_PATH ?? "/api/v1");
  if (!/^\/(?!\/)[a-zA-Z0-9/_-]+$/.test(path))
    throw new Error("Use a same-origin API path.");
  return path.replace(/\/$/, "");
}
let session: SessionData | undefined;
let pending: Promise<SessionData> | undefined;
export function clearSession() {
  session = undefined;
  pending = undefined;
}
function selected(data: SessionData): SessionData {
  if (data.access.status !== "authenticated") return data;
  const business = new URLSearchParams(window.location.search).get("business");
  if (!business) return data;
  const access = {
    ...data.access,
    selectedBusinesses: { ...data.access.selectedBusinesses },
  };
  for (const membership of access.memberships)
    if (
      membership.businessId === business &&
      access.entitlements.some(
        (grant) =>
          grant.productId === membership.productId &&
          grant.businessId === business &&
          grant.status === "active",
      )
    )
      access.selectedBusinesses[membership.productId] = business;
  session = { ...data, access };
  return session;
}
export async function api<T>(
  path: string,
  options: { method?: string; data?: unknown; file?: File } = {},
): Promise<T> {
  const method = options.method ?? "GET";
  const headers: Record<string, string> = { Accept: "application/json" };
  let body: BodyInit | undefined;
  if (method !== "GET") {
    const auth = await getSession();
    if (!auth.available)
      throw new ApiError(
        503,
        "service_unavailable",
        "The account service is unavailable.",
      );
    headers["X-CSRF-Token"] = auth.csrfToken;
    if (options.file) {
      const form = new FormData();
      form.append("file", options.file);
      body = form;
    } else {
      headers["Content-Type"] = "application/json";
      body = JSON.stringify(options.data ?? {});
    }
  }
  const response = await fetch(apiBase() + path, {
    method,
    headers,
    credentials: "same-origin",
    ...(body ? { body } : {}),
  });
  if (!response.headers.get("content-type")?.includes("application/json"))
    throw new ApiError(
      502,
      "invalid_response",
      "The API returned an invalid response. Check server routing.",
    );
  const result = await response.json();
  if (!response.ok) {
    if (response.status === 401 || result.error?.code === "csrf_failed")
      clearSession();
    throw new ApiError(
      response.status,
      result.error?.code ?? "request_failed",
      result.error?.message ?? "Request failed.",
      result.error?.fields,
    );
  }
  return result as T;
}
export async function getSession(force = false): Promise<SessionData> {
  if (typeof window === "undefined")
    return {
      access: { status: "unconfigured" },
      user: null,
      csrfToken: "",
      available: false,
    };
  if (force) clearSession();
  if (session) return selected(session);
  if (!pending)
    pending = readAuthenticationSession()
      .then((data) => {
        const legacy = data as typeof data & Partial<SessionData>;
        return {
          access: legacy.access ?? ({ status: "anonymous" } as AccessContext),
          user: legacy.user ?? null,
          csrfToken: data.csrfToken,
        };
      })
      .then((data) => (session = { ...data, available: true }))
      .catch(() => ({
        access: { status: "unconfigured" } as AccessContext,
        user: null,
        csrfToken: "",
        available: false,
      }));
  const result = await pending;
  pending = undefined;
  return selected(result);
}
export function productPath(product: string, business: string) {
  return `/products/${encodeURIComponent(product)}/businesses/${encodeURIComponent(business)}`;
}
