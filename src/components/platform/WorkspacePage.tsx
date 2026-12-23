import { useCallback, useEffect, useState } from "react";
import {
  Menu,
  ChevronLeft,
  LayoutDashboard,
  Boxes,
  Building2,
  ShieldCheck,
  Bell,
  History,
  Receipt,
  LifeBuoy,
  UserRound,
  LogOut,
  X,
} from "lucide-react";
import { Logo, BrandImage } from "@/components/layout/Logo";
import { AuthenticatedAccountMenu } from "./AuthenticatedAccountMenu";
import { BusinessOverview } from "./PurchasePages";
import {
  authRequest,
  type AuthContext,
  type AuthState,
} from "@/lib/central-auth";
import { sessionDestination } from "@/lib/public-session";
import { workspaceTemplate } from "@/lib/workspace-templates";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
type Product = {
  code?: string;
  product_code?: string;
  name: string;
  plan_name?: string;
  lifecycle?: string;
  public_status?: string;
  status?: string;
  expires_at?: string;
  authorized?: boolean;
  executable: boolean;
  accessLabel?: string;
  provider?: string;
};
type WorkspaceData = {
  context?: AuthContext;
  business?: {
    id: string;
    name: string;
    industry_key?: string;
    business_type: string;
    address?: string;
    contact_email?: string;
    contact_phone?: string;
    logo?: string;
  };
  products: Product[];
  activity?: {
    event: string;
    created_at: string;
  }[];
};
export function WorkspacePage() {
  const [state, setState] = useState<AuthState>(),
    [data, setData] = useState<WorkspaceData>(),
    [error, setError] = useState(""),
    [busy, setBusy] = useState(false),
    [mobile, setMobile] = useState(false),
    [collapsed, setCollapsed] = useState(false),
    [desktop, setDesktop] = useState(false),
    [view, setView] = useState("overview"),
    [search, setSearch] = useState(""),
    [notifications, setNotifications] = useState<
      {
        title: string;
        body: string;
        created_at: string;
      }[]
    >([]);
  const load = useCallback(async () => {
    const s = await authRequest<AuthState>("/auth/session");
    setState(s);
    if (s.stage !== "active") {
      window.location.assign(sessionDestination(s));
      return;
    }
    if (!s.phase34) return;
    if (s.context?.platformRole) {
      window.location.assign(s.context?.destination ?? "/login");
      return;
    }
    setData(await authRequest<WorkspaceData>("/workspace/overview"));
  }, []);
  useEffect(() => {
    setView(
      new URLSearchParams(window.location.search).get("view") ?? "overview",
    );
    load().catch((e) => setError(e.message));
  }, [load]);
  useEffect(() => {
    const media = window.matchMedia("(min-width: 1024px)");
    const update = () => setDesktop(media.matches);
    update();
    media.addEventListener("change", update);
    return () => media.removeEventListener("change", update);
  }, []);
  useEffect(() => {
    if (!mobile) return;
    const escape = (e: KeyboardEvent) => {
      if (e.key === "Escape") setMobile(false);
    };
    window.addEventListener("keydown", escape);
    return () => window.removeEventListener("keydown", escape);
  }, [mobile]);
  if (state && !state.phase34) return <BusinessOverview />;
  const context = state?.context,
    business = data?.business;
  const industry =
      (business &&
        ("industry_key" in business ? business.industry_key : undefined)) ||
      data?.business?.business_type ||
      "other",
    template = workspaceTemplate(industry ?? "other");
  const nav = [
    { id: "overview", name: "Overview", icon: LayoutDashboard },
    {
      id: "products",
      name: "My Products",
      icon: Boxes,
    },
    {
      id: "business",
      name: "Business Profile",
      icon: Building2,
    },
    { id: "activity", name: "Reports and activity", icon: History },
    ...(["main_owner", "co_owner"].includes(context?.role ?? "")
      ? [{ id: "billing", name: "Subscription and billing", icon: Receipt }]
      : []),
    { id: "notifications", name: "Notifications", icon: Bell },
    { id: "profile", name: "Profile settings", icon: UserRound },
    { id: "security", name: "Account security", icon: ShieldCheck },
    { id: "help", name: "Help and support", icon: LifeBuoy },
  ];
  const products = (
    <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
      {data?.products?.length ? (
        data.products.map((p, i) => (
          <article
            key={p.code ?? p.product_code ?? i}
            className="rounded-2xl border border-slate-200 bg-white p-6 shadow-sm"
          >
            <Boxes className="mb-4 text-orange-600" />
            <div className="flex flex-wrap items-start justify-between gap-2">
              <h3 className="font-semibold text-slate-900">{p.name}</h3>
              <span className="rounded-full bg-slate-100 px-3 py-1 text-xs">
                {(
                  p.public_status ??
                  p.lifecycle ??
                  p.status ??
                  "Unavailable"
                ).replaceAll("_", " ")}
              </span>
            </div>
            <p className="mt-3 text-sm text-slate-600">{p.plan_name}</p>
            {p.expires_at && (
              <p className="mt-3 text-xs text-slate-500">
                Valid until {new Date(p.expires_at + "Z").toLocaleDateString()}
              </p>
            )}
            <p className="mt-4 rounded-lg bg-amber-50 p-3 text-xs leading-6 text-amber-950">
              {p.executable
                ? "Available through its authorized product workspace."
                : "This product is not yet released for execution."}
            </p>
          </article>
        ))
      ) : (
        <div className="rounded-2xl border bg-white p-6 text-sm text-slate-600">
          No authorized products in this workspace.
        </div>
      )}
    </div>
  );
  const selected = nav.find((n) => n.id === view) ?? nav[0]!;
  return (
    <div className="min-h-screen bg-slate-50 text-slate-900">
      {mobile && (
        <button
          type="button"
          aria-label="Close sidebar overlay"
          onClick={() => setMobile(false)}
          className="fixed inset-0 z-40 bg-slate-950/50 lg:hidden"
        />
      )}
      <aside
        className={`fixed inset-y-0 left-0 z-50 flex flex-col bg-[#101b33] p-4 text-white transition-transform motion-reduce:transition-none ${collapsed ? "lg:w-24" : "lg:w-64"} ${mobile ? "translate-x-0" : "-translate-x-full lg:translate-x-0"} w-64`}
        aria-label="Workspace navigation"
        inert={!mobile && !desktop}
        aria-hidden={!mobile && !desktop}
      >
        <div className="flex h-32 shrink-0 items-center justify-between px-2">
          <Logo
            variant="dark-background"
            className={collapsed ? "h-12 w-12" : "h-28 w-48"}
          />
          <button
            aria-label="Close workspace navigation"
            onClick={() => setMobile(false)}
            className="p-2 lg:hidden"
          >
            <X size={18} />
          </button>
        </div>
        <p
          className={`my-5 px-3 text-xs uppercase tracking-widest text-orange-300 ${collapsed ? "lg:sr-only" : ""}`}
        >
          {"Business workspace"}
        </p>
        <nav className="flex-1 space-y-1 overflow-y-auto">
          {nav.map((n) => (
            <button
              key={n.id}
              title={n.name}
              aria-current={view === n.id ? "page" : undefined}
              onClick={() => {
                setView(n.id);
                setMobile(false);
                if (n.id === "notifications")
                  authRequest<{
                    items: typeof notifications;
                  }>("/workspace/notifications")
                    .then((r) => setNotifications(r.items))
                    .catch((e) => setError(e.message));
              }}
              className={`flex min-h-11 w-full items-center gap-3 rounded-xl px-3 text-left text-sm ${view === n.id ? "bg-orange-500/20 text-orange-200" : "text-slate-300 hover:bg-white/10"}`}
            >
              <n.icon size={19} />
              <span className={collapsed ? "lg:sr-only" : ""}>{n.name}</span>
            </button>
          ))}
        </nav>
        <button
          onClick={() =>
            authRequest("/auth/logout", {})
              .then(() => window.location.assign("/login"))
              .catch((e) => setError(e.message))
          }
          className="mt-3 flex min-h-11 items-center gap-3 rounded-xl border border-white/20 px-3 text-sm"
        >
          <LogOut size={18} />
          <span className={collapsed ? "lg:sr-only" : ""}>Sign out</span>
        </button>
        <button
          onClick={() => setCollapsed(!collapsed)}
          aria-label="Toggle sidebar width"
          className="mt-4 hidden min-h-11 items-center gap-2 rounded-xl border border-white/20 p-3 lg:flex"
        >
          <ChevronLeft size={18} />
          {!collapsed && "Collapse"}
        </button>
      </aside>
      <div
        className={collapsed ? "lg:pl-24" : "lg:pl-64"}
        inert={mobile && !desktop}
      >
        <header className="sticky top-0 z-30 flex min-h-20 items-center justify-between gap-3 border-b bg-white/95 px-4 backdrop-blur sm:px-8">
          <div className="flex min-w-0 items-center gap-3">
            <BrandImage
              variant="light-background"
              alt="Blitz Elements"
              className="hidden h-12 w-12 shrink-0 object-contain sm:block"
            />
            <button
              className="p-2 lg:hidden"
              aria-label="Open workspace navigation"
              onClick={() => setMobile(true)}
            >
              <Menu />
            </button>
            <div className="min-w-0">
              <p className="text-xs text-slate-500">
                {"Workspace / " + (context?.role.replaceAll("_", " ") ?? "")}
              </p>
              <p className="truncate font-semibold">
                {business?.name ?? "Your business"}
              </p>
            </div>
          </div>
          {context && (
            <AuthenticatedAccountMenu
              context={context}
              profileHref={"/business" + "?view=profile"}
            />
          )}
        </header>
        <main className="mx-auto max-w-screen-2xl space-y-7 p-4 sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-3">
            <div>
              <p className="mb-2 text-xs font-semibold uppercase tracking-[.2em] text-orange-700">
                {"Your Blitz workspace"}
              </p>
              {data?.business?.logo && (
                <img
                  src={data.business.logo}
                  alt="Business logo"
                  className="mb-3 h-16 w-16 rounded-xl border bg-white object-contain"
                />
              )}
              <h1 className="font-display text-2xl font-semibold sm:text-3xl">
                {view === "overview" ? template.title : selected.name}
              </h1>
            </div>
            <a
              href="/account/security"
              className="inline-flex min-h-11 items-center gap-2 rounded-full border bg-white px-4 text-sm"
            >
              <ShieldCheck size={17} />
              Account security
            </a>
          </div>
          {error && (
            <p
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4 text-sm"
            >
              {error}
            </p>
          )}
          {!data && !error && (
            <p role="status">Loading your authorized workspace…</p>
          )}
          {data && (
            <>
              {view === "overview" && (
                <>
                  <div className="grid gap-4 sm:grid-cols-3">
                    {[
                      ["Workspace", business?.name ?? "Your business"],
                      ["Access", context?.role.replaceAll("_", " ")],
                      [
                        "Security",
                        context?.assurance === "password+trusted_device"
                          ? "Trusted device · fresh MFA for sensitive changes"
                          : "Authenticator verified",
                      ],
                    ].map(([k, v]) => (
                      <article
                        key={k}
                        className="rounded-2xl border bg-white p-5"
                      >
                        <p className="text-xs text-slate-500">{k}</p>
                        <p className="mt-2 break-words font-semibold">{v}</p>
                      </article>
                    ))}
                  </div>
                  {template.sections.map((section) =>
                    section === "products" ? (
                      <section key="products">
                        <h2 className="mb-4 font-semibold">
                          {template.productHeading}
                        </h2>
                        {products}
                      </section>
                    ) : (
                      <Activity key="activity" items={data.activity ?? []} />
                    ),
                  )}
                </>
              )}
              {view === "products" && products}
              {view === "business" && (
                <section className="rounded-2xl border bg-white p-6">
                  <h2 className="font-semibold">{data.business?.name}</h2>
                  <dl className="mt-4 space-y-4 text-sm">
                    {[
                      ["Industry", template.industry],
                      ["Address", data.business?.address],
                      ["Business email", data.business?.contact_email],
                      ["Phone", data.business?.contact_phone],
                    ].map(([k, v]) => (
                      <div key={k}>
                        <dt className="text-slate-500">{k}</dt>
                        <dd className="mt-1 break-all">
                          {v ?? "Not provided"}
                        </dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}
              {view === "activity" && <Activity items={data.activity ?? []} />}{" "}
              {view === "billing" && (
                <section className="rounded-2xl border bg-white p-6">
                  <h2 className="font-semibold">Subscription history</h2>
                  <p className="mt-2 text-sm text-slate-500">
                    Non-charging development records are not financial
                    settlement or revenue.
                  </p>
                  <div className="mt-5 space-y-4">
                    {data.products.map((p, i) => (
                      <div key={i} className="rounded-xl border p-4">
                        <p>
                          {p.name} · {p.plan_name}
                        </p>
                        <p className="mt-2 text-sm">
                          {p.status} ·{" "}
                          {p.provider?.startsWith("mock")
                            ? "Non-charging development checkout"
                            : p.provider === "complimentary"
                              ? "Complimentary business access"
                              : "Subscription record"}
                        </p>
                        <p className="mt-2 text-xs">
                          {p.expires_at
                            ? "Expires " +
                              new Date(p.expires_at + "Z").toLocaleDateString()
                            : "No expiry configured"}
                        </p>
                      </div>
                    ))}
                  </div>
                </section>
              )}
              {view === "notifications" && (
                <section className="rounded-2xl border bg-white p-6">
                  <h2 className="font-semibold">Notifications</h2>
                  {notifications.length ? (
                    notifications.map((n, i) => (
                      <article key={i} className="mt-4 border-t pt-4">
                        <h3>{n.title}</h3>
                        <p className="mt-2 text-sm">{n.body}</p>
                      </article>
                    ))
                  ) : (
                    <p className="mt-3 text-sm text-slate-500">
                      No account notifications.
                    </p>
                  )}
                </section>
              )}
              {view === "profile" && (
                <form
                  className="space-y-4 rounded-2xl border bg-white p-6"
                  onSubmit={async (e) => {
                    e.preventDefault();
                    try {
                      await authRequest("/workspace/profile", {
                        name: new FormData(e.currentTarget).get("name"),
                      });
                      await load();
                    } catch (e) {
                      setError(
                        e instanceof Error ? e.message : "Update failed.",
                      );
                    }
                  }}
                >
                  <label className="block text-sm">
                    Profile name
                    <Input
                      name="name"
                      defaultValue={context?.name}
                      required
                      maxLength={120}
                    />
                  </label>
                  <p className="break-all text-sm">
                    Login: {context?.identifier}
                  </p>
                  <Button>Save profile</Button>
                </form>
              )}
              {view === "security" && (
                <section className="rounded-2xl border bg-white p-6">
                  <h2 className="font-semibold">Account security</h2>
                  <p className="mt-3 text-sm">
                    Manage your password, authenticator, recovery codes, trusted
                    devices and sessions through your existing security
                    settings.
                  </p>
                  <a
                    href="/account/security"
                    className="mt-5 inline-block text-primary underline"
                  >
                    Open account security
                  </a>
                </section>
              )}
              {view === "help" && (
                <section className="rounded-2xl border bg-white p-6">
                  <h2 className="font-semibold">Help and support</h2>
                  <p className="mt-3 text-sm">
                    Keep your account details private. Account recovery requires
                    independent verification.
                  </p>
                  <a
                    href="/recovery-assistance"
                    className="mt-5 inline-block text-primary underline"
                  >
                    Need help recovering your account?
                  </a>
                </section>
              )}
            </>
          )}
        </main>
      </div>
    </div>
  );
}
function Activity({
  items,
}: {
  items: {
    event: string;
    created_at: string;
  }[];
}) {
  return (
    <section className="rounded-2xl border bg-white p-6">
      <h2 className="font-semibold">Recent activity</h2>
      {items.length ? (
        <ul className="mt-4 space-y-4">
          {items.map((a, i) => (
            <li key={i} className="border-l-2 border-orange-200 pl-3 text-sm">
              <p>{a.event.replaceAll("_", " ")}</p>
              <time className="text-xs text-slate-500">{a.created_at}</time>
            </li>
          ))}
        </ul>
      ) : (
        <p className="mt-4 text-sm text-slate-500">
          No activity recorded in this workspace.
        </p>
      )}
    </section>
  );
}
