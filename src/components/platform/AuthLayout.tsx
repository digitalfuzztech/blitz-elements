import { Link, Outlet } from "@tanstack/react-router";
import { ShieldCheck, Layers, ArrowUpRight, ArrowLeft } from "lucide-react";
import { Logo } from "@/components/layout/Logo";
export function AuthLayout() {
  return (
    <div className="min-h-dvh bg-[#faf9f6] lg:grid lg:grid-cols-[45%_55%]">
      <aside className="relative overflow-hidden bg-[#101b33] px-6 py-5 text-white sm:px-10 lg:sticky lg:top-0 lg:flex lg:h-dvh lg:flex-col lg:px-12 lg:py-10 xl:px-16">
        <Logo variant="dark-background" className="h-28 w-28 lg:h-40 lg:w-40" />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-48 -right-48 hidden h-[600px] w-[600px] rounded-full border border-white/10 lg:block"
        />
        <div
          aria-hidden
          className="pointer-events-none absolute -bottom-28 -right-28 hidden h-[400px] w-[400px] rounded-full border border-orange-500/20 lg:block"
        />
        <div className="relative my-auto hidden max-w-lg py-14 lg:block">
          <p className="mb-6 flex items-center gap-3 text-xs font-semibold uppercase tracking-[0.22em] text-orange-300">
            <span className="h-px w-8 bg-orange-400" />
            The Blitz workspace
          </p>
          <h2 className="font-display text-4xl font-semibold leading-[1.14] tracking-tight xl:text-5xl 2xl:text-6xl">
            Your business.
            <br />
            One powerful
            <br />
            <span className="text-orange-400">ecosystem.</span>
          </h2>
          <p className="mt-7 max-w-md text-base leading-7 text-slate-300">
            Technology, intelligence and business tools, connected in one secure
            workspace.
          </p>
          <ul className="mt-10 space-y-5 text-sm text-slate-200">
            {[
              [Layers, "One unified business workspace"],
              [ShieldCheck, "Secure account management"],
              [ArrowUpRight, "Built for your business to grow"],
            ].map(([Icon, text]) => {
              const Mark = Icon as typeof Layers;
              return (
                <li key={String(text)} className="flex items-center gap-3">
                  <span className="grid h-9 w-9 place-items-center rounded-lg border border-white/10 text-orange-300">
                    <Mark size={17} />
                  </span>
                  {String(text)}
                </li>
              );
            })}
          </ul>
        </div>
        <p className="relative hidden text-xs text-slate-400 lg:block">
          Copyright {new Date().getFullYear()} Blitz Elements. All rights
          reserved.
        </p>
      </aside>
      <section className="relative flex min-h-[calc(100dvh-152px)] flex-col lg:min-h-dvh">
        <header className="px-6 py-5 text-sm sm:px-10 lg:px-12 lg:py-8">
          <Link
            to="/"
            className="inline-flex items-center gap-2 rounded-md text-slate-500 transition-colors hover:text-orange-700 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
          >
            <ArrowLeft size={16} />
            Back to website
          </Link>
        </header>
        <main
          id="main"
          className="mx-auto flex w-full max-w-[560px] flex-1 flex-col justify-center px-6 pb-10 pt-4 sm:px-10 lg:px-12 lg:py-8"
        >
          <Outlet />
        </main>
        <footer className="px-6 py-5 text-center text-xs text-slate-500">
          Protected account access. Your credentials stay private.
        </footer>
      </section>
    </div>
  );
}
