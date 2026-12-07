import { useQuery } from "@tanstack/react-query";
import { api, productPath } from "@/lib/api";
import { useAccount } from "./useAccount";
export function ChatbotDashboard() {
  const account = useAccount();
  const access = account.data?.access;
  const business =
    access?.status === "authenticated"
      ? access.selectedBusinesses["whatsapp-ai-chatbot"]
      : undefined;
  const query = useQuery({
    queryKey: ["chatbot", business],
    queryFn: () =>
      api<{ role: string; message: string; integrationStatus: string }>(
        productPath("whatsapp-ai-chatbot", business ?? "0") + "/dashboard",
      ),
    enabled: !!business,
  });
  return (
    <div className="p-6">
      {query.isPending && <p role="status">Loading authorized product…</p>}
      {query.error && <p role="alert">{query.error.message}</p>}
      {query.data && (
        <>
          <h2 className="font-semibold">
            Messaging integration: {query.data.integrationStatus}
          </h2>
          <p className="mt-3">{query.data.message}</p>
          <p className="mt-3 text-sm text-muted-foreground">
            Business {business} · Role {query.data.role}. No messages have been
            sent by this application.
          </p>
        </>
      )}
    </div>
  );
}
