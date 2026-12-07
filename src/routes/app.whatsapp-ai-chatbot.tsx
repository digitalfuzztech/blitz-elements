import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/layout/Logo";
import { AccountMenu } from "@/components/platform/AccountMenu";
import { AccessDenied, EmptyState } from "@/components/task-manager/PageStates";
import { guardRoute } from "@/lib/route-access";
import { privatePageHead, routes } from "@/lib/routes";
import { useAccount } from "@/components/platform/useAccount";
import { ChatbotDashboard } from "@/components/platform/ChatbotDashboard";

export const Route = createFileRoute("/app/whatsapp-ai-chatbot")({
  beforeLoad: ({ context }) =>
    guardRoute(context.access, "business", "whatsapp-ai-chatbot"),
  head: () => privatePageHead("WhatsApp AI Chatbot"),
  component: ChatbotFoundation,
});

function ChatbotFoundation() {
  const account = useAccount();
  const { accessDecision } = Route.useRouteContext();
  if (accessDecision === "denied") return <AccessDenied />;
  return (
    <div className="min-h-dvh bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-6 py-5">
        <Logo />
        <AccountMenu />
      </header>
      <main id="main" className="mx-auto max-w-5xl px-5 py-10">
        <Link to={routes.portal} className="text-sm text-primary underline">
          My Products
        </Link>
        <h1 className="mt-5 text-3xl font-semibold">WhatsApp AI Chatbot</h1>
        <section className="mt-6 rounded-xl border border-border bg-card">
          {account.data?.available ? (
            <ChatbotDashboard />
          ) : (
            <EmptyState
              title="Chatbot application is unavailable"
              description="This separate product foundation has no connected account, entitlement, business membership, WhatsApp integration, or customer conversations."
            />
          )}
        </section>
      </main>
    </div>
  );
}
