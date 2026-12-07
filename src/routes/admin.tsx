import { createFileRoute, Link } from "@tanstack/react-router";
import { Logo } from "@/components/layout/Logo";
import {
  AccessDenied,
  AppErrorState,
  EmptyState,
  PageHeader,
} from "@/components/task-manager/PageStates";
import { guardRoute } from "@/lib/route-access";
import { privatePageHead, routes } from "@/lib/routes";
import { useAccount } from "@/components/platform/useAccount";
import { AdminConsole } from "@/components/platform/AdminConsole";

export const Route = createFileRoute("/admin")({
  beforeLoad: ({ context }) => guardRoute(context.access, "platform-admin"),
  head: () => privatePageHead("Platform administration"),
  component: AdminPage,
  errorComponent: ({ reset }) => (
    <AppErrorState
      reset={reset}
      returnTo={routes.home}
      returnLabel="Public website"
    />
  ),
});

function AdminPage() {
  const account = useAccount();
  const { accessDecision } = Route.useRouteContext();
  if (accessDecision === "denied")
    return <AccessDenied returnTo={routes.home} returnLabel="Public website" />;
  return (
    <div className="min-h-dvh bg-surface">
      <header className="flex flex-wrap items-center justify-between gap-4 border-b border-border bg-card px-6 py-5">
        <Logo />
        <Link
          to={routes.home}
          className="rounded-sm text-sm text-primary underline"
        >
          Public website
        </Link>
      </header>
      <main id="main" className="mx-auto max-w-5xl px-5 py-10">
        <PageHeader
          title="Platform administration"
          breadcrumb={[{ label: "Blitz Elements", to: routes.home }]}
          description="A separate route area for platform operations, independent of business ownership."
        />
        <section className="rounded-xl border border-border bg-card">
          {account.data?.available ? (
            <AdminConsole />
          ) : (
            <EmptyState
              title="Platform administration is unavailable"
              description="No admin account is authenticated. Platform identity checks, server authorization, and administrative data are not connected. This foundation provides no administrative capabilities."
            />
          )}
        </section>
      </main>
    </div>
  );
}
