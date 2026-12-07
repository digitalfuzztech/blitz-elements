import { Link, Outlet } from "@tanstack/react-router";
import { Logo } from "@/components/layout/Logo";
import { routes } from "@/lib/routes";

export function AuthLayout() {
  return (
    <div className="min-h-dvh bg-surface">
      <header className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-6">
        <Logo />
        <Link
          to={routes.home}
          className="rounded-sm text-sm text-muted-foreground underline"
        >
          Back to website
        </Link>
      </header>
      <main id="main" className="mx-auto max-w-lg px-5 py-10 sm:py-16">
        <div className="rounded-2xl border border-border bg-card p-6 shadow-sm sm:p-9">
          <Outlet />
        </div>
        <p className="mt-6 text-center text-xs leading-relaxed text-muted-foreground">
          Blitz Elements · Account foundation
        </p>
      </main>
    </div>
  );
}
