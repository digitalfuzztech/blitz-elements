import { PasswordInput } from "@/components/ui/password-input";
import { useState, type FormEvent } from "react";
import { api } from "@/lib/api";
import { useAccount } from "./useAccount";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export function AccountSettings() {
  const account = useAccount();
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  async function submit(event: FormEvent<HTMLFormElement>, password: boolean) {
    event.preventDefault();
    const form = event.currentTarget;
    setBusy(true);
    setMessage("");
    try {
      const result = await api<{ message: string }>(
        password ? "/account/password" : "/account/profile",
        {
          method: password ? "POST" : "PATCH",
          data: Object.fromEntries(new FormData(form)),
        },
      );
      form.reset();
      setMessage(result.message);
      await account.refresh();
      if (password) window.location.assign("/login");
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Account update failed.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <section id="account" className="rounded-xl border bg-card p-6">
      <h2 className="text-xl font-semibold">Profile and security</h2>
      <p className="mt-2 text-sm text-muted-foreground">
        One account across your Blitz Elements products. Password changes sign
        out every session.
      </p>
      <div className="mt-5 grid gap-6 md:grid-cols-2">
        <form onSubmit={(e) => void submit(e, false)}>
          <fieldset disabled={busy} className="space-y-3">
            <Label htmlFor="profile-name">Your name</Label>
            <Input
              id="profile-name"
              name="name"
              defaultValue={account.data?.user?.name ?? ""}
              required
              maxLength={120}
              autoComplete="name"
            />
            <Button type="submit">Update profile</Button>
          </fieldset>
        </form>
        <form onSubmit={(e) => void submit(e, true)}>
          <fieldset disabled={busy} className="space-y-3">
            <Label htmlFor="current-password">Current password</Label>
            <PasswordInput
              id="current-password"
              name="currentPassword"
              required
              autoComplete="current-password"
            />
            <Label htmlFor="new-password">New password (12–72 bytes)</Label>
            <PasswordInput
              id="new-password"
              name="password"
              minLength={12}
              maxLength={72}
              required
              autoComplete="new-password"
            />
            <Button type="submit">Change password</Button>
          </fieldset>
        </form>
      </div>
      {message && (
        <p role="status" className="mt-4 text-sm">
          {message}
        </p>
      )}
    </section>
  );
}
