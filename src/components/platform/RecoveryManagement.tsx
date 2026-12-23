import { useState } from "react";
import { authRequest } from "@/lib/central-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
type Row = Record<string, unknown> & {
  id?: string;
  user_id?: string;
  name?: string;
  email?: string;
  role?: string;
  status?: string;
  requested_identifier?: string;
  verified_contact?: string;
  mfa_enrolled?: number;
  created_at?: string;
  reason?: string;
  memberships?: Row[];
  verification_note?: string;
  high_risk?: number;
  history?: Row[];
  action?: string;
  justification?: string;
  workspace_count?: number;
};
export function RecoveryManagement({
  items,
  internal,
  reload,
  filterStatus = "open",
}: {
  items: Row[];
  internal: boolean;
  reload: () => Promise<void>;
  filterStatus?: string;
}) {
  const [message, setMessage] = useState(""),
    [busy, setBusy] = useState(false);
  return (
    <section className="space-y-5">
      <div>
        <h2 className="text-xl font-semibold">Account Recovery</h2>
        <p className="mt-2 text-sm text-slate-600">
          Verify through independent evidence. Never request a customer's
          password, authenticator secret or recovery codes.
        </p>
        <a href="/account/security" className="text-sm text-primary underline">
          Reauthenticate before sensitive actions
        </a>
      </div>
      {message && <p role="status">{message}</p>}
      <form method="get" className="flex flex-wrap items-end gap-3">
        <input type="hidden" name="view" value="recovery" />
        <label className="text-sm">
          Request status
          <select
            name="status"
            defaultValue={filterStatus}
            className="ml-3 min-h-11 rounded-lg border bg-white px-3"
          >
            <option value="open">Pending requests</option>
            <option value="all">All requests</option>
            <option value="completed">Completed</option>
            <option value="rejected">Rejected</option>
          </select>
        </label>
        <Button>Apply filter</Button>
      </form>
      {!items.length && (
        <p className="rounded-xl border bg-white p-6">No recovery requests.</p>
      )}
      {items.map((r) => (
        <article key={String(r.id)} className="rounded-2xl border bg-white p-5">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h3 className="font-semibold">
              Request {String(r.id).slice(0, 12)}
            </h3>
            <span className="rounded-full bg-orange-50 px-3 py-1 text-xs">
              {String(r.status)}
            </span>
          </div>
          <dl className="mt-4 grid gap-3 text-sm sm:grid-cols-2">
            {[
              ["Login identifier", r.requested_identifier],
              ["Customer", r.name ?? "No eligible customer linked"],
              [
                "Previously verified contact",
                r.verified_contact ?? "Unavailable",
              ],
              [
                "Security",
                r.mfa_enrolled
                  ? "Authenticator enrolled"
                  : "No verified authenticator",
              ],
              ["Submitted", r.created_at],
              ["Reason", r.reason],
            ].map(([k, v]) => (
              <div key={String(k)}>
                <dt className="text-slate-500">{String(k)}</dt>
                <dd className="break-words">{String(v)}</dd>
              </div>
            ))}
          </dl>
          <ul className="mt-4 text-sm">
            {(Array.isArray(r.memberships) ? r.memberships : []).map(
              (m: Row, i) => (
                <li key={i}>
                  {String(m.name)} · {String(m.role)} · {String(m.status)}
                </li>
              ),
            )}
          </ul>
          {r.verification_note && (
            <p className="mt-3 text-sm">
              Verification record: {String(r.verification_note)}
            </p>
          )}
          {Number(r.high_risk) === 1 && (
            <p className="mt-3 rounded-lg bg-amber-50 p-3 text-sm">
              High risk: independent Internal Admin approval required.
            </p>
          )}
          <details className="mt-4">
            <summary className="cursor-pointer text-sm">
              Recent request and action history
            </summary>
            <ul className="mt-3 space-y-2 text-xs">
              {(Array.isArray(r.history) ? r.history : []).map((h: Row, i) => (
                <li key={i}>
                  {String(h.created_at)} · {String(h.action)} ·{" "}
                  {String(h.justification)}
                </li>
              ))}
            </ul>
          </details>
          {!["completed", "rejected"].includes(String(r.status)) && (
            <form
              className="mt-5 space-y-4 border-t pt-5"
              onSubmit={async (e) => {
                e.preventDefault();
                if (busy) return;
                const f = new FormData(e.currentTarget);
                setBusy(true);
                try {
                  const result = await authRequest<{ message: string }>(
                    "/administration/recovery",
                    {
                      requestId: r.id,
                      action: f.get("action"),
                      confirmIdentifier: f.get("confirmIdentifier"),
                      justification: f.get("justification"),
                      verificationNote: f.get("verificationNote"),
                      methods: f.getAll("methods"),
                      suspectedTakeover: f.get("suspectedTakeover") === "on",
                    },
                  );
                  setMessage(result.message);
                  await reload();
                } catch (e) {
                  setMessage(e instanceof Error ? e.message : "Action failed.");
                } finally {
                  setBusy(false);
                }
              }}
            >
              <Label htmlFor={"confirm-" + r.id}>
                Confirm affected login email
              </Label>
              <Input
                id={"confirm-" + r.id}
                name="confirmIdentifier"
                type="email"
                required
                autoComplete="off"
              />
              <Label htmlFor={"reason-" + r.id}>Recorded justification</Label>
              <textarea
                id={"reason-" + r.id}
                name="justification"
                minLength={20}
                maxLength={1000}
                required
                className="w-full rounded-lg border p-3"
              />
              {!internal && (
                <fieldset className="space-y-2 rounded-xl border p-4">
                  <legend className="text-sm font-medium">
                    Independent identity verification
                  </legend>
                  {[
                    [
                      "known_phone",
                      "Callback using a previously established phone",
                    ],
                    ["live_video", "Live identity interview"],
                    [
                      "business_records",
                      "Previously established business records",
                    ],
                    [
                      "legal_documents",
                      "Authorized document review (store reference only)",
                    ],
                    [
                      "prior_verified_support",
                      "Prior verified support history",
                    ],
                  ].map(([key, label]) => (
                    <label key={key} className="flex gap-3 text-sm">
                      <input type="checkbox" name="methods" value={key} />
                      {label}
                    </label>
                  ))}
                  <Label htmlFor={"evidence-" + r.id}>
                    Evidence reference and outcome
                  </Label>
                  <textarea
                    id={"evidence-" + r.id}
                    name="verificationNote"
                    maxLength={1000}
                    className="w-full rounded-lg border p-3"
                  />
                  <label className="flex gap-3 text-sm">
                    <input name="suspectedTakeover" type="checkbox" />
                    Suspected account takeover
                  </label>
                </fieldset>
              )}
              <Label htmlFor={"action-" + r.id}>Recovery action</Label>
              <select
                id={"action-" + r.id}
                name="action"
                required
                className="w-full rounded-lg border p-3"
              >
                {internal ? (
                  <option value="review">
                    Approve independent recovery review
                  </option>
                ) : (
                  <>
                    <option value="verify">Record identity verification</option>
                    <option value="password-reset">
                      Initiate ordinary password reset
                    </option>
                    <option value="recover">
                      Complete recovery: invalidate credentials and require new
                      MFA
                    </option>
                    <option value="reject">Reject request</option>
                  </>
                )}
              </select>
              <label className="flex gap-3 text-sm">
                <input type="checkbox" required />I confirm this specific
                identity and the selected security action.
              </label>
              <Button disabled={busy}>Record recovery action</Button>
            </form>
          )}
        </article>
      ))}
    </section>
  );
}
