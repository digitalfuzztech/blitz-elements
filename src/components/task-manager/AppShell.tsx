import { useState } from "react";
import { Link, Outlet, useRouterState } from "@tanstack/react-router";
import {
  Bell,
  Building2,
  ChartNoAxesCombined,
  ChevronDown,
  FolderKanban,
  LayoutDashboard,
  ListTodo,
  Menu,
  Settings,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import {
  Sheet,
  SheetContent,
  SheetDescription,
  SheetTitle,
  SheetTrigger,
} from "@/components/ui/sheet";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { AccountMenu } from "@/components/platform/AccountMenu";
import { routes } from "@/lib/routes";
import { cn } from "@/lib/utils";
import { useAccount } from "@/components/platform/useAccount";

const navigation = [
  { label: "Overview", to: routes.dashboard, icon: LayoutDashboard },
  { label: "Projects", to: routes.projects, icon: FolderKanban },
  { label: "My tasks", to: routes.tasks, icon: ListTodo },
  { label: "Reports", to: routes.reports, icon: ChartNoAxesCombined },
  { label: "Settings", to: routes.settings, icon: Settings },
];

export function BusinessSwitcher() {
  const account = useAccount();
  const access = account.data?.access;
  if (access?.status === "authenticated")
    return (
      <div>
        <label
          htmlFor="business-switch"
          className="text-xs text-muted-foreground"
        >
          Business
        </label>
        <select
          id="business-switch"
          className="mt-2 w-full rounded-md border bg-card p-2 text-sm"
          value={access.selectedBusinesses["task-manager"] ?? ""}
          onChange={(e) =>
            window.location.assign(
              `/app/task-manager?business=${e.target.value}`,
            )
          }
        >
          {access.memberships
            .filter((m) => m.productId === "task-manager")
            .map((m) => (
              <option key={m.businessId} value={m.businessId}>
                Business {m.businessId} · {m.role}
              </option>
            ))}
        </select>
      </div>
    );
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          className="h-auto w-full justify-between py-3"
        >
          <span className="flex min-w-0 items-center gap-2">
            <Building2 aria-hidden />
            <span className="truncate text-left">
              <span className="block text-xs text-muted-foreground">
                Business
              </span>
              <span className="block">Not connected</span>
            </span>
          </span>
          <ChevronDown aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="start" className="max-w-[calc(100vw-2rem)]">
        <h2 className="text-sm font-semibold">Choose a business</h2>
        <p className="mt-2 text-sm text-muted-foreground">
          Business membership and switching will be available after
          authentication and Task Manager product access are connected.
        </p>
        <Link
          to={routes.setup}
          className="mt-4 inline-flex rounded-sm text-sm font-medium text-primary underline"
        >
          View setup
        </Link>
      </PopoverContent>
    </Popover>
  );
}

export function AppSidebar({ onNavigate }: { onNavigate?: () => void }) {
  const pathname = useRouterState({
    select: (state) => state.location.pathname,
  });
  return (
    <div className="flex h-full flex-col overflow-y-auto bg-card p-4">
      <div className="px-1 py-3">
        <Logo />
        <p className="mt-2 text-xs font-medium text-muted-foreground">
          Task Manager
        </p>
      </div>
      <div className="my-5">
        <BusinessSwitcher />
      </div>
      <nav aria-label="Task Manager">
        <ul className="space-y-1">
          {navigation.map(({ label, to, icon: Icon }) => {
            const active =
              to === routes.dashboard
                ? pathname === to || pathname === `${to}/`
                : pathname === to || pathname.startsWith(`${to}/`);
            return (
              <li key={to}>
                <Link
                  to={to}
                  onClick={onNavigate}
                  aria-current={active ? "page" : undefined}
                  className={cn(
                    "flex items-center gap-3 rounded-lg px-3 py-2.5 text-sm font-medium transition-colors",
                    active
                      ? "bg-accent text-primary"
                      : "text-muted-foreground hover:bg-surface hover:text-foreground",
                  )}
                >
                  <Icon aria-hidden className="h-4 w-4" />
                  {label}
                </Link>
              </li>
            );
          })}
        </ul>
      </nav>
      <div className="mt-auto border-t border-border pt-5 text-xs leading-relaxed text-muted-foreground">
        <p className="font-semibold text-foreground">Application foundation</p>
        <p className="mt-1">No account or business data is connected.</p>
        <Link
          to={routes.portal}
          onClick={onNavigate}
          className="mt-3 inline-flex rounded-sm text-primary underline"
        >
          My Products
        </Link>
        <Link
          to={routes.home}
          onClick={onNavigate}
          className="mt-3 inline-flex rounded-sm text-primary underline"
        >
          Back to website
        </Link>
      </div>
    </div>
  );
}

export function Notifications() {
  return (
    <Popover>
      <PopoverTrigger asChild>
        <Button size="icon" variant="ghost" aria-label="Open notifications">
          <Bell aria-hidden />
        </Button>
      </PopoverTrigger>
      <PopoverContent align="end" className="max-w-[calc(100vw-2rem)]">
        <h2 className="text-sm font-semibold">Notifications</h2>
        <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
          Notifications are not connected yet. There is no notification history
          to display.
        </p>
      </PopoverContent>
    </Popover>
  );
}

export function AppTopBar() {
  const [mobileOpen, setMobileOpen] = useState(false);
  return (
    <header className="sticky top-0 z-30 flex h-16 items-center justify-between gap-3 border-b border-border bg-card px-4 sm:px-6">
      <div className="flex min-w-0 items-center gap-3">
        <Sheet open={mobileOpen} onOpenChange={setMobileOpen}>
          <SheetTrigger asChild>
            <Button
              size="icon"
              variant="outline"
              aria-label="Open application navigation"
              className="lg:hidden"
            >
              <Menu aria-hidden />
            </Button>
          </SheetTrigger>
          <SheetContent side="left" className="w-[min(20rem,90vw)] p-0">
            <SheetTitle className="sr-only">Application navigation</SheetTitle>
            <SheetDescription className="sr-only">
              Navigate the Task Manager foundation.
            </SheetDescription>
            <AppSidebar onNavigate={() => setMobileOpen(false)} />
          </SheetContent>
        </Sheet>
        <span className="truncate text-sm font-semibold">Task Manager</span>
        <span className="hidden rounded-md border border-border bg-surface px-2 py-1 text-[10px] font-semibold tracking-wide text-muted-foreground uppercase sm:inline">
          Foundation
        </span>
      </div>
      <div className="flex items-center gap-1 sm:gap-2">
        <Notifications />
        <AccountMenu />
      </div>
    </header>
  );
}

export function AppShell() {
  const account = useAccount();
  return (
    <div className="min-h-dvh bg-surface lg:grid lg:grid-cols-[240px_minmax(0,1fr)]">
      <aside className="sticky top-0 hidden h-dvh border-r border-border lg:block">
        <AppSidebar />
      </aside>
      <div className="min-w-0">
        <AppTopBar />
        <main id="main" className="mx-auto max-w-[1440px] p-4 sm:p-6 lg:p-8">
          {!account.data?.available && (
            <div
              role="note"
              className="mb-6 rounded-lg border border-primary/20 bg-accent px-4 py-3 text-xs leading-relaxed text-accent-foreground"
            >
              Foundation preview · Authentication and storage are not connected.
              No records are loaded or saved.
            </div>
          )}
          <Outlet />
        </main>
      </div>
    </div>
  );
}
