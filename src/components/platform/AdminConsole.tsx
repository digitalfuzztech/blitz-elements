import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api } from "@/lib/api";
import { Button } from "@/components/ui/button";
type Data = {
  requests: { id: string; name: string; requested_type: string }[];
  audit: { id: string; event: string; actor_id: string; created_at: string }[];
  plans: {
    id: string;
    name: string;
    currency: string;
    amount_minor: string;
    enabled: number;
  }[];
};
export function AdminConsole() {
  const query = useQuery({
    queryKey: ["admin"],
    queryFn: () => api<Data>("/admin"),
  });
  const [message, setMessage] = useState("");
  async function review(id: string, status: string) {
    try {
      await api(`/admin/requests/${id}`, { method: "PATCH", data: { status } });
      await query.refetch();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Review failed.");
    }
  }
  return (
    <div className="space-y-6 p-5">
      {query.isPending && <p role="status">Loading staff data…</p>}
      {query.error && <p role="alert">{query.error.message}</p>}
      {message && <p role="alert">{message}</p>}
      <section>
        <h2 className="font-semibold">Business type change requests</h2>
        {query.data?.requests.length === 0 && (
          <p className="mt-3">No pending requests.</p>
        )}
        {query.data?.requests.map((r) => (
          <div
            key={r.id}
            className="my-3 flex flex-wrap items-center gap-3 rounded border p-3"
          >
            <span>
              {r.name} → {r.requested_type}
            </span>
            <Button onClick={() => void review(r.id, "approved")}>
              Approve
            </Button>
            <Button
              variant="outline"
              onClick={() => void review(r.id, "rejected")}
            >
              Reject
            </Button>
          </div>
        ))}
      </section>
      <section>
        <h2 className="font-semibold">Security audit</h2>
        {query.data?.audit.map((a) => (
          <p key={a.id} className="mt-2 text-sm">
            {a.event} · actor {a.actor_id} · {a.created_at}
          </p>
        ))}
      </section>
      <section>
        <h2 className="font-semibold">Approved product plans</h2>
        {query.data?.plans.map((p) => (
          <p key={p.id} className="mt-2 text-sm">
            {p.name} · {p.amount_minor} minor units {p.currency} ·{" "}
            {p.enabled ? "Enabled" : "Disabled"}
          </p>
        ))}
        <p className="mt-3 text-sm text-muted-foreground">
          Provision pricing through the protected CLI. No customer profile can
          grant staff access.
        </p>
      </section>
    </div>
  );
}
