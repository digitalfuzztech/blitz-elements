import type { ReactNode } from "react";
import { Link, useRouter } from "@tanstack/react-router";
import { AlertCircle, FolderOpen } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Skeleton } from "@/components/ui/skeleton";
import { routes, type AppPath } from "@/lib/routes";

export function PageHeader({
  title,
  description,
  actions,
  breadcrumb,
}: {
  title: string;
  description: string;
  actions?: ReactNode;
  breadcrumb?: { label: string; to: AppPath }[];
}) {
  return (
    <header className="mb-6">
      <nav
        aria-label="Breadcrumb"
        className="mb-4 text-xs text-muted-foreground"
      >
        <ol className="flex flex-wrap items-center gap-2">
          {(
            breadcrumb ?? [{ label: "Task Manager", to: routes.dashboard }]
          ).map((item) => (
            <li key={item.to}>
              <Link to={item.to} className="rounded-sm hover:text-foreground">
                {item.label}
              </Link>
              <span aria-hidden className="ml-2">
                /
              </span>
            </li>
          ))}
          <li aria-current="page">{title}</li>
        </ol>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-4">
        <div>
          <h1 className="text-2xl font-semibold sm:text-3xl">{title}</h1>
          <p className="mt-2 max-w-2xl text-sm leading-relaxed text-muted-foreground">
            {description}
          </p>
        </div>
        {actions && <div className="flex flex-wrap gap-2">{actions}</div>}
      </div>
    </header>
  );
}

export function EmptyState({
  title,
  description,
  action,
}: {
  title: string;
  description: string;
  action?: ReactNode;
}) {
  return (
    <div className="flex flex-col items-center px-5 py-14 text-center">
      <span className="mb-4 grid h-12 w-12 place-items-center rounded-xl border border-border bg-accent text-primary">
        <FolderOpen aria-hidden className="h-5 w-5" />
      </span>
      <h2 className="text-base font-semibold">{title}</h2>
      <p className="mt-2 max-w-md text-sm leading-relaxed text-muted-foreground">
        {description}
      </p>
      {action && <div className="mt-5">{action}</div>}
    </div>
  );
}

export function PageSkeleton() {
  return (
    <div role="status" aria-label="Loading page" className="space-y-5">
      <span className="sr-only">Loading page</span>
      <Skeleton className="h-8 w-44" />
      <Skeleton className="h-4 w-64 max-w-full" />
      <div className="grid gap-4 sm:grid-cols-3">
        {[1, 2, 3].map((key) => (
          <Skeleton key={key} className="h-28" />
        ))}
      </div>
      <Skeleton className="h-64 w-full" />
    </div>
  );
}

export function AppErrorState({
  reset,
  returnTo = routes.dashboard,
  returnLabel = "Overview",
}: {
  reset: () => void;
  returnTo?: AppPath;
  returnLabel?: string;
}) {
  const router = useRouter();
  return (
    <div
      role="alert"
      className="rounded-xl border border-border bg-card p-8 text-center"
    >
      <AlertCircle aria-hidden className="mx-auto h-7 w-7 text-destructive" />
      <h1 className="mt-4 text-xl font-semibold">This view couldn’t load</h1>
      <p className="mt-2 text-sm text-muted-foreground">
        Try again, or use the navigation link below.
      </p>
      <div className="mt-5 flex flex-wrap justify-center gap-3">
        <Button
          onClick={() => {
            void router.invalidate();
            reset();
          }}
        >
          Try again
        </Button>
        <Button asChild variant="outline">
          <Link to={returnTo}>{returnLabel}</Link>
        </Button>
      </div>
    </div>
  );
}

export function AccessDenied({
  returnTo = routes.portal,
  returnLabel = "My Products",
}: { returnTo?: AppPath; returnLabel?: string } = {}) {
  return (
    <main id="main" className="mx-auto max-w-xl px-6 py-20">
      <EmptyState
        title="Access unavailable"
        description="This area requires the appropriate account permissions. Route checks are only a navigation layer; server authorization is required before connecting data."
        action={
          <Button asChild variant="outline">
            <Link to={returnTo}>{returnLabel}</Link>
          </Button>
        }
      />
    </main>
  );
}
