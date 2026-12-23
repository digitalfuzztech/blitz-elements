import { AuthenticatedAccountMenu } from "./AuthenticatedAccountMenu";
import { PasswordInput } from "@/components/ui/password-input";
import { sessionDestination } from "@/lib/public-session";
import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { Link } from "@tanstack/react-router";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  authRequest,
  type AuthState,
  type AuthContext,
} from "@/lib/central-auth";

type Mode =
  | "login"
  | "forgot"
  | "reset"
  | "complete"
  | "verify"
  | "security"
  | "landing"
  | "contact";
type SecurityData = {
  trustedDevices: {
    id: string;
    display_name: string;
    browser: string;
    os: string;
    created_at: number;
    last_used_at: number;
    expires_at: number;
    current: boolean;
    status: string;
  }[];
  context: AuthContext;
  currentSession: string;
  sessions: {
    id: string;
    browser: string;
    stage: string;
    created_at: number;
    last_seen: number;
  }[];
  events: { id: string; event: string; result: string; created_at: string }[];
  recoveryCodesRemaining: number;
};
export function AuthPage({ mode, role }: { mode: Mode; role?: string }) {
  const linkToken = useRef("");
  const [state, setState] = useState<AuthState>();
  const [context, setContext] = useState<AuthContext>();
  const [security, setSecurity] = useState<SecurityData>();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [recoveryMode, setRecoveryMode] = useState(false);
  const [recoverySent, setRecoverySent] = useState(false);
  const [enrollment, setEnrollment] = useState<{
    manualKey: string;
    qrDataUrl: string;
  }>();
  const [codes, setCodes] = useState<string[]>([]);
  const [destination, setDestination] = useState("");
  useEffect(() => {
    if (linkToken.current) return;
    const fragment = new URLSearchParams(window.location.hash.slice(1));
    const query = new URLSearchParams(window.location.search);
    linkToken.current = fragment.get("token") ?? query.get("token") ?? "";
    if (linkToken.current)
      window.history.replaceState(null, "", window.location.pathname);
  }, []);
  const load = useCallback(async () => {
    const next = await authRequest<AuthState>("/auth/session");
    setState(next);
    if (mode === "verify" && next.setupRequired) {
      window.location.replace("/onboarding");
      return;
    }
    if (mode === "login" && next.stage !== "anonymous") {
      window.location.replace(sessionDestination(next));
      return;
    }
    if (mode === "security")
      setSecurity(await authRequest<SecurityData>("/account/security"));
    if (mode === "landing")
      setContext(
        await authRequest<AuthContext>(
          "/account/verify/" + encodeURIComponent(role ?? ""),
        ),
      );
  }, [mode, role]);
  useEffect(() => {
    load().catch((e) => setMessage(e.message));
  }, [load]);
  const submitting = useRef(false);
  async function run(action: () => Promise<void>) {
    if (submitting.current) return;
    submitting.current = true;
    setBusy(true);
    setMessage("");
    try {
      await action();
    } catch (e) {
      setMessage(
        e instanceof Error ? e.message : "Unable to complete this request.",
      );
    } finally {
      submitting.current = false;
      setBusy(false);
    }
  }
  function fields(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    return Object.fromEntries(new FormData(event.currentTarget));
  }
  const password = (
    name = "password",
    label = "Password",
    creating = false,
  ) => (
    <div className="space-y-2">
      <Label htmlFor={`${name}-${label.replace(/\s+/g, "-")}`}>{label}</Label>
      <PasswordInput
        id={`${name}-${label.replace(/\s+/g, "-")}`}
        name={name}
        required
        minLength={creating ? 12 : 1}
        maxLength={1024}
        autoComplete={creating ? "new-password" : "current-password"}
      />
    </div>
  );
  const code = (
    <div className="space-y-2">
      <Label htmlFor="code">Authenticator or recovery code</Label>
      <Input
        id="code"
        name="code"
        required
        autoComplete="one-time-code"
        maxLength={24}
        spellCheck={false}
        autoCapitalize="none"
      />
    </div>
  );
  const submit = (text: string) => (
    <Button type="submit" disabled={busy || !state} className="w-full">
      {busy ? "Please wait - " : text}
    </Button>
  );
  const logout = (
    <Button
      variant="outline"
      disabled={busy || !state}
      onClick={() =>
        run(async () => {
          await authRequest("/auth/logout", {});
          window.location.assign("/login");
        })
      }
    >
      Sign out
    </Button>
  );
  return (
    <div className="min-w-0 space-y-5">
      <h1 className="text-2xl font-semibold">
        {
          {
            login: "Welcome back",
            forgot: "Forgot your password?",
            reset: "Create a new password",
            complete: "Activate your account",
            verify: "Secure your account",
            security: "Account security",
            landing: "Authenticated identity",
            contact: "Verify contact email",
          }[mode]
        }
      </h1>
      {message && (
        <p role="status" className="break-words rounded border p-3 text-sm">
          {message}
        </p>
      )}
      {!state && !message && <p role="status">Connecting securely - </p>}
      {mode === "contact" && (
        <Button
          disabled={busy || !state}
          onClick={() =>
            run(async () => {
              const result = await authRequest<{ message: string }>(
                "/auth/verify-contact",
                { token: linkToken.current },
              );
              setMessage(result.message);
            })
          }
        >
          Verify contact email
        </Button>
      )}
      {mode === "login" && state?.stage === "anonymous" && (
        <>
          <p className="text-sm text-muted-foreground">
            Sign in to your Blitz workspace.
          </p>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              const data = fields(e);
              run(async () => {
                const result = await authRequest<{ destination: string }>(
                  "/auth/login",
                  { ...data, rememberMe: data["rememberMe"] === "on" },
                );
                window.location.assign(result.destination);
              });
            }}
          >
            <Label htmlFor="identifier">Email or Business Login ID</Label>
            <Input
              id="identifier"
              name="identifier"
              autoComplete="username"
              type="text"
              required
              maxLength={254}
              autoCapitalize="none"
              spellCheck={false}
            />
            {password()}
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                name="rememberMe"
                className="h-4 w-4 accent-orange-600"
              />
              Remember Me
            </label>
            {submit("Sign In")}
          </form>
          <Link to="/forgot-password" className="text-primary underline">
            Forgot password
          </Link>
          {(state.phase3 || state.phase35) && (
            <a
              href="/request-password"
              className="ml-5 text-sm text-primary underline"
            >
              Request Password
            </a>
          )}
          <p className="text-sm text-muted-foreground">
            {state.phase3 || state.phase35 ? (
              <>
                Have an invitation or purchase?{" "}
                <a href="/purchase/continue" className="text-primary underline">
                  Continue your setup
                </a>
                .{" "}
              </>
            ) : (
              "Registration is invitation-only. "
            )}{" "}
            Business Login IDs are not email mailboxes. Initial two-factor
            authentication is required for every account.
          </p>
        </>
      )}
      {state?.phase34 &&
        ["login", "forgot", "reset", "verify"].includes(mode) && (
          <a
            href="/recovery-assistance"
            className="block text-sm text-primary underline"
          >
            Need help recovering your account?
          </a>
        )}
      {mode === "forgot" && !recoverySent && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            const data = fields(e);
            run(async () => {
              const result = await authRequest<{ message: string }>(
                "/auth/forgot-password",
                data,
              );
              setMessage(result.message);
              setRecoverySent(true);
            });
          }}
        >
          <p>
            Enter your login identifier. Recovery goes to your verified real
            contact email.
          </p>
          <Label htmlFor="identifier">Email or Business Login ID</Label>
          <Input
            id="identifier"
            name="identifier"
            autoComplete="username"
            required
          />
          {submit("Send recovery link")}
        </form>
      )}
      {mode === "forgot" && recoverySent && (
        <div
          role="status"
          className="rounded-xl border border-orange-100 bg-orange-50 p-5 text-sm"
        >
          If an eligible account matches the information provided, password
          recovery instructions will be sent to its registered contact email.
          Please allow a few minutes before trying again.
        </div>
      )}
      {mode === "forgot" && (
        <Link
          to="/login"
          className="inline-block text-sm text-primary underline"
        >
          Return to login
        </Link>
      )}
      {(mode === "reset" || mode === "complete") && (
        <form
          className="space-y-4"
          onSubmit={(e) => {
            const data = fields(e);
            run(async () => {
              const token = linkToken.current;
              const result = await authRequest<{ message: string }>(
                mode === "reset" ? "/auth/reset-password" : "/auth/activate",
                { ...data, token },
              );
              window.history.replaceState(null, "", window.location.pathname);
              setMessage(result.message);
            });
          }}
        >
          <p className="text-sm">
            Use your invitation or recovery link. Choose a unique passphrase of
            at least 12 characters.
          </p>
          {password("password", "New password", true)}
          {password("passwordConfirmation", "Confirm password", true)}
          {submit(mode === "reset" ? "Update password" : "Activate account")}
        </form>
      )}
      {mode === "verify" && state && (
        <>
          {state.stage === "anonymous" && (
            <p>Sign in before completing authentication.</p>
          )}
          {state.stage === "enroll" && !enrollment && (
            <Button
              disabled={busy || !state}
              onClick={() =>
                run(async () =>
                  setEnrollment(await authRequest("/auth/mfa/enroll", {})),
                )
              }
            >
              Set up authenticator
            </Button>
          )}
          {enrollment && !codes.length && (
            <section
              className="space-y-3"
              aria-label="Authenticator enrollment"
            >
              <p>
                Scan this private QR code with your authenticator. Never share
                the setup key.
              </p>
              <img
                src={enrollment.qrDataUrl}
                alt="Private authenticator enrollment QR code"
                width={260}
                height={260}
              />
              <details>
                <summary className="cursor-pointer text-sm text-primary">
                  Use a manual setup key
                </summary>
                <p
                  className="break-all font-mono"
                  aria-label="Manual setup key"
                >
                  {enrollment.manualKey}
                </p>
              </details>
            </section>
          )}
          {(state.stage === "challenge" ||
            (state.stage === "enroll" && enrollment)) &&
            !codes.length && (
              <form
                className="space-y-4"
                onSubmit={(e) => {
                  const data = fields(e);
                  run(async () => {
                    const result = await authRequest<{
                      recoveryCodes: string[];
                      context: AuthContext;
                    }>("/auth/mfa/verify", {
                      ...data,
                      trustDevice: data["trustDevice"] === "on",
                    });
                    setEnrollment(undefined);
                    setCodes(result.recoveryCodes);
                    setDestination(result.context.destination);
                    if (!result.recoveryCodes.length)
                      window.location.assign(result.context.destination);
                  });
                }}
              >
                <div className="space-y-2">
                  <Label htmlFor="mfa-code">
                    {recoveryMode ? "Recovery code" : "Authenticator code"}
                  </Label>
                  <Input
                    id="mfa-code"
                    name="code"
                    required
                    autoComplete="one-time-code"
                    inputMode={recoveryMode ? "text" : "numeric"}
                    maxLength={recoveryMode ? 24 : 6}
                  />
                </div>
                {state.stage === "challenge" && (
                  <button
                    type="button"
                    className="text-sm text-primary underline"
                    onClick={() => setRecoveryMode(!recoveryMode)}
                  >
                    {recoveryMode ? "Use authenticator" : "Use a recovery code"}
                  </button>
                )}
                {!!state.trustDays && !recoveryMode && (
                  <div className="rounded-lg border p-3 text-sm">
                    <label className="flex items-center gap-2">
                      <input
                        name="trustDevice"
                        type="checkbox"
                        className="h-4 w-4 accent-orange-600"
                      />
                      Trust this device for {state.trustDays} days
                    </label>
                    <p className="mt-2 text-xs text-muted-foreground">
                      Only select this option on a private device that you
                      control. Sensitive changes still require fresh two-factor
                      authentication.
                    </p>
                  </div>
                )}
                {submit("Verify second factor")}
              </form>
            )}
          {state.stage === "active" && !codes.length && (
            <a
              href={state.context?.destination}
              className="text-primary underline"
            >
              Continue to your account
            </a>
          )}
          {logout}
        </>
      )}
      {!!codes.length && (
        <section
          className="space-y-3 rounded border p-4"
          aria-label="Recovery codes"
        >
          <h2 className="font-semibold">Save your recovery codes privately</h2>
          <p>
            Shown once. Each code can be used once instead of your
            authenticator. Store them offline or in your password manager.
          </p>
          <ul className="space-y-1 font-mono text-sm">
            {codes.map((c) => (
              <li key={c}>{c}</li>
            ))}
          </ul>
          <Button
            onClick={() => {
              setCodes([]);
              if (destination) window.location.assign(destination);
            }}
          >
            I have saved my codes
          </Button>
        </section>
      )}
      {mode === "landing" && context && (
        <section className="space-y-3 break-words">
          <AuthenticatedAccountMenu
            context={context}
            profileHref={context.destination}
          />
          <p>{context.name}</p>
          {context.onboardingStatus === "pending" && (
            <p>
              Business onboarding is pending. No business workspace exists;
              setup will be available in Phase 3.
            </p>
          )}
          <p>Login: {context.identifier}</p>
          <p>Role: {context.role}</p>
          {context.membership && (
            <>
              <p>Business: {context.membership.name}</p>
              <p>Membership role: {context.membership.role}</p>
            </>
          )}
          <p>Contact verified: {context.emailVerified ? "Yes" : "No"}</p>
          <p>
            Authenticator verified this sign-in:{" "}
            {context.mfaVerified ? "Yes" : "No"}
          </p>
          <Link to="/account/security" className="text-primary underline">
            Security settings
          </Link>
          <div>{logout}</div>
        </section>
      )}
      {mode === "security" && security && (
        <div className="space-y-6">
          {!security.context.emailVerified && (
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  const result = await authRequest<{ message: string }>(
                    "/account/email-verification",
                    {},
                  );
                  setMessage(result.message);
                })
              }
            >
              Verify real contact email
            </Button>
          )}
          <p className="break-words">
            {security.context.emailVerified
              ? "Verified contact"
              : "Unverified contact"}
            : {security.context.contactEmail}
          </p>
          <p>
            Authentication:{" "}
            {security.context.assurance
              .replace("password+mfa", "Password + two-factor authentication")
              .replace("password+trusted_device", "Password + trusted device")}
            . {security.recoveryCodesRemaining} unused recovery codes.
          </p>
          <form
            className="space-y-4 rounded border p-4"
            onSubmit={(e) => {
              const data = fields(e);
              run(async () => {
                await authRequest("/account/reauthenticate", data);
                setMessage(
                  "Identity confirmed for sensitive changes for five minutes.",
                );
              });
            }}
          >
            <h2 className="font-semibold">
              Confirm identity for sensitive changes
            </h2>
            {password()}
            {code}
            {submit("Confirm identity")}
          </form>
          <form
            className="space-y-4 rounded border p-4"
            onSubmit={(e) => {
              const data = fields(e);
              run(async () => {
                const result = await authRequest<{ message: string }>(
                  "/account/password",
                  data,
                );
                setMessage(result.message);
                setSecurity(undefined);
              });
            }}
          >
            <h2 className="font-semibold">Change password</h2>
            {password("currentPassword", "Current password")}
            {password("password", "New password", true)}
            {password("passwordConfirmation", "Confirm password", true)}
            {submit("Change password")}
          </form>
          <Button
            variant="outline"
            disabled={busy || !state}
            onClick={() =>
              run(async () => {
                const result = await authRequest<{ recoveryCodes: string[] }>(
                  "/account/recovery-codes",
                  {},
                );
                setCodes(result.recoveryCodes);
                await load();
              })
            }
          >
            Regenerate recovery codes
          </Button>
          <Button
            variant="outline"
            disabled={busy || !state}
            onClick={() =>
              run(async () => {
                if (
                  !window.confirm(
                    "Reset your authenticator and sign out all devices? You must enroll again.",
                  )
                )
                  return;
                const result = await authRequest<{ message: string }>(
                  "/account/mfa/reset",
                  {},
                );
                setMessage(result.message);
                setSecurity(undefined);
              })
            }
          >
            Reset my authenticator
          </Button>
          <section className="space-y-3">
            <h2 className="font-semibold">Active sessions</h2>
            <Button
              variant="outline"
              disabled={busy}
              onClick={() =>
                run(async () => {
                  if (
                    !window.confirm(
                      "Sign out every active session, including this one? Device trust remains unless removed separately.",
                    )
                  )
                    return;
                  await authRequest("/account/sessions/revoke", {
                    sessionId: "all",
                  });
                  window.location.assign("/login");
                })
              }
            >
              Sign out all devices
            </Button>
            <Button
              variant="outline"
              disabled={busy || !state}
              onClick={() =>
                run(async () => {
                  await authRequest("/account/sessions/revoke", {
                    sessionId: "others",
                  });
                  await load();
                })
              }
            >
              Sign out other devices
            </Button>
            <ul className="space-y-3">
              {security.sessions.map((s) => (
                <li key={s.id} className="space-y-2 rounded border p-3 text-sm">
                  <p className="break-all">{s.browser}</p>
                  <p>
                    {s.id === security.currentSession
                      ? "Current session"
                      : "Other session"}{" "}
                    - {s.stage}
                  </p>
                  <p>
                    Created{" "}
                    {new Date(Number(s.created_at) * 1000).toLocaleString()}
                  </p>
                  <p>
                    Last active{" "}
                    {new Date(Number(s.last_seen) * 1000).toLocaleString()}
                  </p>
                  <Button
                    variant="outline"
                    disabled={busy || !state}
                    onClick={() =>
                      run(async () => {
                        await authRequest("/account/sessions/revoke", {
                          sessionId: s.id,
                        });
                        await load();
                      })
                    }
                  >
                    Revoke session
                  </Button>
                </li>
              ))}
            </ul>
          </section>
          <section id="trusted-devices" className="space-y-3">
            <h2 className="text-lg font-semibold">Trusted Devices</h2>
            <p className="text-sm text-muted-foreground">
              Device trust permits password login on a verified browser until
              its fixed expiry. Removing trust alone keeps active sessions;
              removing and signing out terminates associated sessions.
            </p>
            {["remove", "remove_and_signout"].map((action) => (
              <Button
                key={action}
                variant="outline"
                disabled={busy}
                onClick={() =>
                  run(async () => {
                    if (
                      !window.confirm(
                        action === "remove"
                          ? "Remove all device trust? Active sessions remain."
                          : "Remove all trust and sign out associated sessions?",
                      )
                    )
                      return;
                    const r = await authRequest<{ message: string }>(
                      "/account/trusted-devices",
                      { deviceId: "all", action },
                    );
                    setMessage(r.message);
                    await load();
                  })
                }
              >
                {action === "remove"
                  ? "Remove all trusted devices"
                  : "Remove all and sign out"}
              </Button>
            ))}
            {!security.trustedDevices.length && (
              <p className="text-sm">No trusted devices.</p>
            )}
            {security.trustedDevices.map((device) => (
              <article
                key={device.id}
                className="space-y-2 rounded-xl border p-4 text-sm"
              >
                <h3 className="font-semibold">
                  {device.display_name}
                  {device.current ? " (this browser)" : ""}
                </h3>
                <p className="break-words">
                  {device.os} - {device.status}
                </p>
                <p>
                  First trusted:{" "}
                  {new Date(Number(device.created_at) * 1000).toLocaleString()}
                </p>
                <p>
                  Last used:{" "}
                  {new Date(
                    Number(device.last_used_at) * 1000,
                  ).toLocaleString()}
                </p>
                <p>
                  Expires:{" "}
                  {new Date(Number(device.expires_at) * 1000).toLocaleString()}
                </p>
                <div className="flex flex-wrap gap-2">
                  {["rename", "remove", "remove_and_signout"].map((action) => (
                    <Button
                      key={action}
                      variant="outline"
                      disabled={busy}
                      onClick={() =>
                        run(async () => {
                          const name =
                            action === "rename"
                              ? window.prompt(
                                  "Device name",
                                  device.display_name,
                                )
                              : undefined;
                          if (action === "rename" && !name) return;
                          if (
                            action !== "rename" &&
                            !window.confirm(
                              action === "remove"
                                ? "Remove trust? Active sessions remain."
                                : "Remove trust and sign out associated sessions?",
                            )
                          )
                            return;
                          const r = await authRequest<{ message: string }>(
                            "/account/trusted-devices",
                            {
                              deviceId: device.id,
                              action,
                              ...(name ? { name } : {}),
                            },
                          );
                          setMessage(r.message);
                          await load();
                        })
                      }
                    >
                      {action === "rename"
                        ? "Rename"
                        : action === "remove"
                          ? "Remove trust"
                          : "Remove and sign out"}
                    </Button>
                  ))}
                </div>
              </article>
            ))}
            <Button
              variant="outline"
              onClick={() =>
                run(async () => {
                  await authRequest("/auth/logout-forget", {});
                  window.location.assign("/login");
                })
              }
            >
              Sign out and forget this device
            </Button>
          </section>
          <section>
            <h2 className="font-semibold">Personal security history</h2>
            <ul className="space-y-2 text-sm">
              {security.events.map((e) => (
                <li key={e.id}>
                  {e.created_at} -{" "}
                  {e.event
                    .replaceAll("_", " ")
                    .replace(/\bmfa\b/gi, "two-factor authentication")}{" "}
                  - {e.result}
                </li>
              ))}
            </ul>
          </section>
          {logout}
        </div>
      )}
      {mode !== "login" && (
        <div>
          <Link to="/login" className="text-sm text-primary underline">
            Back to login
          </Link>
        </div>
      )}
    </div>
  );
}
