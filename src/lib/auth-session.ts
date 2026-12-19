import type { AuthState } from "./central-auth";
export class AuthenticationError extends Error {
  public status: number;
  public code: string;
  constructor(status: number, code: string, message: string) {
    super(message);
    this.status = status;
    this.code = code;
  }
}
export async function decodeAuthenticationResponse(response: Response) {
  if (!response.headers.get("content-type")?.includes("application/json")) {
    throw new AuthenticationError(
      response.status,
      "service_unavailable",
      "We're unable to sign you in right now. Please try again shortly.",
    );
  }
  let body;
  try {
    body = await response.json();
  } catch {
    throw new AuthenticationError(
      response.status,
      "service_unavailable",
      "We're unable to sign you in right now. Please try again shortly.",
    );
  }
  if (!response.ok) {
    const code = body.error?.code ?? "request_failed";
    const message =
      code === "invalid_credentials"
        ? "Incorrect login details. Please try again."
        : code === "canonical_origin_required"
          ? "Open http://localhost:3001 to sign in."
          : code === "csrf_failed" ||
              code === "session_expired" ||
              code === "authentication_required"
            ? "Your session has expired. Please try again."
            : response.status >= 500
              ? "We're unable to sign you in right now. Please try again shortly."
              : response.status === 429
                ? "Too many attempts. Please wait before trying again."
                : (body.error?.message ?? "Unable to complete this request.");
    throw new AuthenticationError(response.status, code, message);
  }
  return body;
}
let pending: Promise<AuthState> | undefined;
export function invalidateAuthenticationObservation() {
  pending = undefined;
}
export function readAuthenticationSession(): Promise<AuthState> {
  if (pending) return pending;
  const request = fetch("/api/v1/auth/session", {
    credentials: "same-origin",
    cache: "no-store",
    headers: { Accept: "application/json" },
  })
    .catch(() => {
      throw new AuthenticationError(
        0,
        "network_failure",
        "Unable to connect. Check your internet connection and try again.",
      );
    })
    .then(decodeAuthenticationResponse) as Promise<AuthState>;
  pending = request;
  void request
    .finally(() => {
      if (pending === request) pending = undefined;
    })
    .catch(() => {});
  return request;
}
