import { Link } from "@tanstack/react-router";
import { LockKeyhole } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { routes } from "@/lib/routes";
import { useState, type FormEvent } from "react";
import { api, clearSession } from "@/lib/api";
import { useAccount } from "./useAccount";

export function AuthPage({
  mode,
}: {
  mode: "login" | "forgot" | "reset" | "complete";
}) {
  const account = useAccount();
  if (account.data?.available)
    return <ConnectedAuth mode={mode} refresh={account.refresh} />;
  const content = {
    login: {
      title: "Login to Blitz Elements",
      description:
        "Sign in to your Blitz Elements account to access your products.",
    },
    forgot: {
      title: "Forgot your password?",
      description:
        "Password recovery will be available after the account service is connected.",
    },
    reset: {
      title: "Reset your password",
      description:
        "Password updates will require a verified, expiring recovery link.",
    },
    complete: {
      title: "Complete account access",
      description:
        "This page is reserved for verified authentication callbacks.",
    },
  }[mode];
  return (
    <>
      <span className="mb-5 grid h-11 w-11 place-items-center rounded-xl bg-accent text-primary">
        <LockKeyhole aria-hidden className="h-5 w-5" />
      </span>
      <h1 className="text-2xl font-semibold">{content.title}</h1>
      <p className="mt-3 text-sm leading-relaxed text-muted-foreground">
        {content.description}
      </p>
      <div
        role="note"
        id="auth-status"
        className="my-6 rounded-lg border border-border bg-surface p-4 text-sm leading-relaxed"
      >
        Authentication is not connected. This page cannot sign you in, send
        recovery email, or update a password. Please do not enter credentials.
      </div>
      {mode !== "complete" && (
        <fieldset disabled aria-describedby="auth-status" className="space-y-4">
          <legend className="sr-only">Account form — unavailable</legend>
          {mode !== "reset" && (
            <div>
              <Label htmlFor="auth-email">Email address</Label>
              <Input
                id="auth-email"
                type="email"
                autoComplete="email"
                placeholder="you@company.com"
                className="mt-2"
              />
            </div>
          )}
          {(mode === "login" || mode === "reset") && (
            <div>
              <Label htmlFor="auth-password">
                {mode === "reset" ? "New password" : "Password"}
              </Label>
              <Input
                id="auth-password"
                type="password"
                autoComplete={
                  mode === "reset" ? "new-password" : "current-password"
                }
                className="mt-2"
              />
            </div>
          )}
          <Button disabled className="w-full">
            {mode === "login"
              ? "Sign In"
              : mode === "forgot"
                ? "Send recovery link — unavailable"
                : "Update password — unavailable"}
          </Button>
        </fieldset>
      )}
      <div className="mt-6 flex flex-wrap justify-between gap-4 text-sm">
        {mode === "login" ? (
          <Link
            to={routes.forgotPassword}
            className="rounded-sm text-primary underline"
          >
            Forgot password
          </Link>
        ) : (
          <Link to={routes.login} className="rounded-sm text-primary underline">
            Back to login
          </Link>
        )}
        <Link to={routes.portal} className="rounded-sm text-primary underline">
          Explore My Products
        </Link>
      </div>
    </>
  );
}

function ConnectedAuth({
  mode,
  refresh,
}: {
  mode: "login" | "forgot" | "reset" | "complete";
  refresh: () => Promise<void>;
}) {
  const [register, setRegister] = useState(false);
  const [staff, setStaff] = useState(false);
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const query = new URLSearchParams(window.location.search);
  const kind = query.get("kind") ?? "verify";
  async function submit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setBusy(true);
    setMessage("");
    const values = Object.fromEntries(new FormData(event.currentTarget));
    try {
      const path =
        mode === "login"
          ? register
            ? "/auth/register"
            : staff
              ? "/auth/staff-login"
              : "/auth/login"
          : mode === "forgot"
            ? "/auth/forgot-password"
            : mode === "reset"
              ? "/auth/reset-password"
              : kind === "invite"
                ? "/invitations/accept"
                : "/auth/verify-email";
      const result = await api<{ message: string }>(path, {
        method: "POST",
        data: { ...values, token: query.get("token") ?? "" },
      });
      clearSession();
      await refresh();
      setMessage(result.message);
      if (mode === "login" && !register)
        window.location.assign(staff ? "/admin" : "/portal");
    } catch (error) {
      setMessage(
        error instanceof Error
          ? error.message
          : "Unable to complete this request.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <>
      <h1 className="text-2xl font-semibold">
        {mode === "login"
          ? register
            ? "Create your Blitz Elements account"
            : "Login to Blitz Elements"
          : mode === "forgot"
            ? "Forgot your password?"
            : mode === "reset"
              ? "Reset your password"
              : "Complete account access"}
      </h1>
      <p className="mt-3 text-sm text-muted-foreground">
        {mode === "login"
          ? "Sign in to your Blitz Elements account to access your products."
          : "Use the secure account link sent to your email. Invitations require signing in with the invited email first."}
      </p>
      <form onSubmit={submit} className="mt-6 space-y-4">
        <fieldset disabled={busy} className="space-y-4">
          {register && (
            <div>
              <Label htmlFor="auth-name">Your name</Label>
              <Input
                id="auth-name"
                name="name"
                required
                maxLength={120}
                autoComplete="name"
              />
            </div>
          )}
          {(mode === "login" || mode === "forgot") && (
            <div>
              <Label htmlFor="auth-email">Email address</Label>
              <Input
                id="auth-email"
                name="email"
                type="email"
                required
                autoComplete="email"
              />
            </div>
          )}
          {(mode === "login" || mode === "reset") && (
            <div>
              <Label htmlFor="auth-password">
                {mode === "reset" ? "New password" : "Password"}
              </Label>
              <Input
                id="auth-password"
                name="password"
                type="password"
                required
                minLength={register || mode === "reset" ? 12 : 1}
                maxLength={72}
                autoComplete={
                  register || mode === "reset"
                    ? "new-password"
                    : "current-password"
                }
              />
            </div>
          )}
          {mode === "login" && !register && (
            <label className="flex items-center gap-2 text-sm">
              <input
                type="checkbox"
                checked={staff}
                onChange={(e) => setStaff(e.target.checked)}
              />
              Platform staff sign-in
            </label>
          )}
          <Button type="submit" className="w-full">
            {busy
              ? "Please wait…"
              : mode === "login"
                ? register
                  ? "Create Account"
                  : "Sign In"
                : mode === "forgot"
                  ? "Send recovery link"
                  : mode === "reset"
                    ? "Update password"
                    : kind === "invite"
                      ? "Accept invitation"
                      : "Verify email"}
          </Button>
        </fieldset>
      </form>
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
      <div className="mt-6 flex flex-wrap gap-4 text-sm">
        {mode === "login" && (
          <button
            type="button"
            className="text-primary underline"
            onClick={() => {
              setRegister(!register);
              setStaff(false);
            }}
          >
            {register ? "Back to sign in" : "Create account"}
          </button>
        )}
        <Link to={routes.forgotPassword} className="text-primary underline">
          Forgot password
        </Link>
        <Link to={routes.login} className="text-primary underline">
          Login
        </Link>
        <Link to={routes.portal} className="text-primary underline">
          My Products
        </Link>
      </div>
    </>
  );
}
