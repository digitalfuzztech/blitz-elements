import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PageHeader } from "./PageStates";
import { routes } from "@/lib/routes";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useAccount } from "@/components/platform/useAccount";

export function SetupPage() {
  const account = useAccount();
  if (account.data?.available)
    return <ConnectedSetup refresh={account.refresh} />;
  return (
    <div className="min-h-dvh bg-surface">
      <header className="mx-auto flex max-w-5xl flex-wrap items-center justify-between gap-4 px-5 py-6">
        <Logo />
        <Link
          to={routes.dashboard}
          className="rounded-sm text-sm text-primary underline"
        >
          Back to application
        </Link>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-5 py-8">
        <PageHeader
          title="Set up Task Manager"
          description="A dedicated onboarding space for a Task Manager business owner to create a workspace and invite a team."
        />
        <div className="grid gap-6 md:grid-cols-[240px_minmax(0,1fr)]">
          <nav aria-label="Setup steps">
            <ol className="space-y-3">
              {[
                "Business details",
                "Invite your team",
                "Create your first project",
              ].map((step, index) => (
                <li
                  key={step}
                  className="flex items-center gap-3 rounded-lg border border-border bg-card p-4 text-sm"
                >
                  <span className="grid h-6 w-6 shrink-0 place-items-center rounded-full bg-accent text-xs font-semibold text-primary">
                    {index + 1}
                  </span>
                  {step}
                </li>
              ))}
            </ol>
          </nav>
          <section className="rounded-xl border border-border bg-card p-6">
            <h2 className="text-lg font-semibold">Business details</h2>
            <p
              id="setup-status"
              role="note"
              className="my-4 text-sm leading-relaxed text-muted-foreground"
            >
              Owner onboarding is not connected yet. Business creation,
              invitations, and project setup require authentication and storage.
              Nothing entered here can be saved.
            </p>
            <fieldset
              disabled
              aria-describedby="setup-status"
              className="space-y-5"
            >
              <legend className="sr-only">
                Business profile — unavailable
              </legend>
              <div>
                <Label htmlFor="business-name">Business name</Label>
                <Input id="business-name" className="mt-2" />
              </div>
              <div>
                <Label htmlFor="business-timezone">Business timezone</Label>
                <Input
                  id="business-timezone"
                  placeholder="Select a timezone when setup is available"
                  className="mt-2"
                />
              </div>
              <Button disabled>Continue — unavailable</Button>
            </fieldset>
          </section>
        </div>
      </main>
    </div>
  );
}

function ConnectedSetup({ refresh }: { refresh: () => Promise<void> }) {
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const product =
    new URLSearchParams(window.location.search).get("product") ===
    "whatsapp-ai-chatbot"
      ? "whatsapp-ai-chatbot"
      : "task-manager";
  async function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    setBusy(true);
    const data = Object.fromEntries(new FormData(e.currentTarget));
    try {
      const result = await api<{ businessId: string }>("/businesses", {
        method: "POST",
        data: {
          ...data,
          product,
          staffCount: Number(data["staffCount"]),
          annualAmountMinor: Number(data["annualAmountMinor"]),
        },
      });
      await refresh();
      window.location.assign(`/app/${product}?business=${result.businessId}`);
    } catch (error) {
      setMessage(
        error instanceof Error ? error.message : "Setup could not be saved.",
      );
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-dvh bg-surface">
      <header className="mx-auto max-w-5xl px-5 py-6">
        <Logo />
      </header>
      <main id="main" className="mx-auto max-w-3xl px-5 py-8">
        <PageHeader
          title={`Set up ${product === "task-manager" ? "Task Manager" : "WhatsApp AI Chatbot"}`}
          description="Configure a business for an active, unallocated product entitlement."
        />
        <form
          onSubmit={submit}
          className="space-y-5 rounded-xl border bg-card p-6"
        >
          <fieldset disabled={busy} className="space-y-4">
            {[
              ["name", "Business name", "text", ""],
              [
                "businessType",
                "Business type (locked after setup)",
                "text",
                "",
              ],
              [
                "annualAmountMinor",
                "Annual transaction amount (minor currency units)",
                "number",
                "0",
              ],
              ["currency", "Currency code", "text", "NPR"],
              ["staffCount", "Staff count", "number", "1"],
              [
                "timezone",
                "Timezone",
                "text",
                Intl.DateTimeFormat().resolvedOptions().timeZone,
              ],
            ].map(([name, label, type, value]) => (
              <div key={name}>
                <Label htmlFor={`setup-${name}`}>{label}</Label>
                <Input
                  id={`setup-${name}`}
                  name={name}
                  type={type}
                  defaultValue={value}
                  required
                  maxLength={120}
                />
              </div>
            ))}
            <Button type="submit">
              {busy ? "Saving…" : "Create business"}
            </Button>
          </fieldset>
          {message && <p role="alert">{message}</p>}
        </form>
        <Link
          to={routes.portal}
          className="mt-5 inline-block text-primary underline"
        >
          My Products
        </Link>
      </main>
    </div>
  );
}
