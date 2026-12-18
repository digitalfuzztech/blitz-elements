export type AuthContext = {
  userId: string;
  accountStatus: string;
  onboardingStatus?: string;
  name: string;
  identifier: string;
  contactEmail: string;
  role: string;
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
};
export async function authRequest<T>(
  path: string,
  data?: Record<string, unknown>,
): Promise<T> {
  let csrf = "";
  if (data) {
    const response = await fetch("/api/v1/auth/session", {
      credentials: "same-origin",
      cache: "no-store",
    });
    if (!response.ok) throw new Error("The account service is unavailable.");
    csrf = (await response.json()).csrfToken;
  }
  const response = await fetch("/api/v1" + path, {
    method: data ? "POST" : "GET",
    credentials: "same-origin",
    cache: "no-store",
    headers: data
      ? { "Content-Type": "application/json", "X-CSRF-Token": csrf }
      : { Accept: "application/json" },
    ...(data ? { body: JSON.stringify(data) } : {}),
  });
  const body = await response.json();
  if (
    response.status === 401 ||
    (data &&
      /^\/(?:auth\/|account\/(?:password|mfa|sessions|trusted))/.test(path))
  ) {
    window.dispatchEvent(new Event("blitz-session-changed"));
    if (typeof BroadcastChannel !== "undefined") {
      const channel = new BroadcastChannel("blitz-session-events");
      channel.postMessage("session-changed");
      channel.close();
    }
  }
  if (!response.ok)
    throw new Error(body.error?.message ?? "Unable to complete this request.");
  return body as T;
}
