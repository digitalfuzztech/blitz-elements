import { useEffect, useRef, useState, type FormEvent } from "react";
import { authRequest } from "@/lib/central-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
export function RecoveryAssistancePage() {
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [reference, setReference] = useState(""),
    [submittedAt, setSubmittedAt] = useState("");
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      const r = await authRequest<{
        message: string;
        reference: string;
        submittedAt: string;
      }>("/auth/recovery-assistance", data);
      setMessage(r.message);
      setReference(r.reference);
      setSubmittedAt(r.submittedAt);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to submit request.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">
        Account recovery assistance
      </h1>
      <p className="text-sm leading-7 text-slate-600">
        Lost your authenticator and recovery codes? Request a review from Blitz
        support. We will verify identity independently before making any
        security changes.
      </p>
      {reference ? (
        <div role="status" className="rounded-xl border bg-orange-50 p-5">
          <p>Request reference</p>
          <p className="break-all font-mono">{reference}</p>
          <p className="mt-4">{message}</p>
          <p className="mt-3 text-sm">
            Status: Received · Submitted{" "}
            <time dateTime={submittedAt}>
              {new Date(submittedAt).toLocaleString()}
            </time>
          </p>
        </div>
      ) : (
        <form onSubmit={submit} className="space-y-4">
          <Label htmlFor="recovery-identifier">Account login identifier</Label>
          <Input
            id="recovery-identifier"
            name="identifier"
            type="email"
            required
            maxLength={254}
            autoComplete="username"
          />
          <Label htmlFor="recovery-reason">Recovery reason</Label>
          <textarea
            id="recovery-reason"
            name="reason"
            required
            maxLength={1000}
            className="min-h-28 w-full rounded-lg border p-3"
          />
          <p className="text-xs leading-6 text-slate-500">
            Do not include passwords, codes, identity documents or sensitive
            payment information. Support will use previously verified contact
            details where available; entering an email does not establish
            ownership.
          </p>
          <Button disabled={busy}>
            {busy ? "Submitting…" : "Request assistance"}
          </Button>
          {message && <p role="alert">{message}</p>}
        </form>
      )}
      <a href="/login" className="block text-sm text-primary underline">
        Back to Login
      </a>
    </section>
  );
}
export function AccountActivationPage() {
  const token = useRef("");
  const [busy, setBusy] = useState(false),
    [message, setMessage] = useState(""),
    [done, setDone] = useState(false);
  useEffect(() => {
    if (token.current) return;
    token.current =
      new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (busy) return;
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    setBusy(true);
    try {
      const r = await authRequest<{ message: string }>("/auth/setup-activate", {
        ...fields,
        token: token.current,
      });
      setMessage(r.message);
      setDone(true);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Unable to activate.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section className="space-y-6">
      <h1 className="font-display text-3xl font-semibold">
        Secure your account
      </h1>
      <p className="text-sm leading-7 text-slate-600">
        Establish your own permanent password. Then sign in and complete
        mandatory authenticator enrollment. This link does not grant workspace
        access.
      </p>
      {!done && (
        <form className="space-y-4" onSubmit={submit}>
          <Label htmlFor="setup-password">Permanent password</Label>
          <PasswordInput
            id="setup-password"
            name="password"
            autoComplete="new-password"
            minLength={12}
            maxLength={1024}
            required
          />
          <Label htmlFor="setup-confirmation">Confirm permanent password</Label>
          <PasswordInput
            id="setup-confirmation"
            name="passwordConfirmation"
            autoComplete="new-password"
            minLength={12}
            maxLength={1024}
            required
          />
          <p className="text-xs text-slate-500">
            Use at least 12 bytes, uppercase and lowercase letters, a number and
            a symbol.
          </p>
          <Button disabled={busy}>
            {busy ? "Saving…" : "Establish permanent password"}
          </Button>
        </form>
      )}
      {message && <p role={done ? "status" : "alert"}>{message}</p>}
      <a className="text-primary underline" href="/login">
        Go to Login
      </a>
    </section>
  );
}
