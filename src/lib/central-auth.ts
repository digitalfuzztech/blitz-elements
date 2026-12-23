import {
  readAuthenticationSession,
  invalidateAuthenticationObservation,
  decodeAuthenticationResponse,
  AuthenticationError,
} from "./auth-session.ts";
export type AuthContext = {
  userId: string;
  accountStatus: string;
  onboardingStatus?: string;
  name: string;
  identifier: string;
  contactEmail: string;
  role: string;
  accountClassification?: "customer" | "platform_admin";
  platformRole: string | null;
  membership: {
    id: string;
    business_id: string;
    role: string;
    name: string;
  } | null;
  emailVerified: boolean;
  mfaVerified: boolean;
  assurance: string;
  destination: string;
};
export type AuthState = {
  stage: "anonymous" | "enroll" | "challenge" | "active";
  csrfToken: string;
  trustDays?: number;
  context?: AuthContext;
  setupRequired?: boolean;
  phase3?: boolean;
  phase34?: boolean;
  phase35?: boolean;
};
export async function authRequest<T>(
  path: string,
  data?: Record<string, unknown>,
): Promise<T> {
  if (!data && path === "/auth/session")
    return readAuthenticationSession() as Promise<T>;
  for (let attempt = 0; attempt < 2; attempt++) {
    const state = data ? await readAuthenticationSession() : undefined;
    let response: Response;
    try {
      response = await fetch("/api/v1" + path, {
        method: data ? "POST" : "GET",
        credentials: "same-origin",
        cache: "no-store",
        headers: data
          ? {
              "Content-Type": "application/json",
              "X-CSRF-Token": state!.csrfToken,
            }
          : { Accept: "application/json" },
        ...(data ? { body: JSON.stringify(data) } : {}),
      });
    } catch {
      throw new AuthenticationError(
        0,
        "network_failure",
        "Unable to connect. Check your internet connection and try again.",
      );
    }
    try {
      const body = await decodeAuthenticationResponse(response);
      if (
        data &&
        /^\/(?:auth\/|(?:phase3|onboarding)\/(?:password|complete|reissue)|account\/(?:password|mfa|sessions|trusted))/.test(
          path,
        )
      ) {
        invalidateAuthenticationObservation();
        window.dispatchEvent(new Event("blitz-session-changed"));
        if (typeof BroadcastChannel !== "undefined") {
          const channel = new BroadcastChannel("blitz-session-events");
          channel.postMessage("session-changed");
          channel.close();
        }
      }
      return body as T;
    } catch (error) {
      if (error instanceof AuthenticationError) {
        // Only CSRF-rejected login is safe to retry: the backend has not authenticated or mutated it.
        if (
          path === "/auth/login" &&
          error.code === "csrf_failed" &&
          attempt === 0
        ) {
          invalidateAuthenticationObservation();
          continue;
        }
        if (
          ["session_expired", "authentication_required"].includes(error.code)
        ) {
          invalidateAuthenticationObservation();
          window.dispatchEvent(new Event("blitz-session-changed"));
        }
      }
      throw error;
    }
  }
  throw new AuthenticationError(
    403,
    "csrf_failed",
    "Your session has expired. Please try again.",
  );
}
