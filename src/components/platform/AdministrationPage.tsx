import { AuthenticatedAccountMenu } from "./AuthenticatedAccountMenu";
import { RecoveryManagement } from "./RecoveryManagement";
import {
  AdminTestingPanel,
  ComplimentaryCustomers,
} from "./CommercialAdministration";
import { useLocation } from "@tanstack/react-router";
import { useCallback, useEffect, useState, type FormEvent } from "react";
import {
  Menu,
  Bell,
  ShieldCheck,
  ChevronLeft,
  ChevronRight,
  Search,
  LayoutDashboard,
  Users,
  Building2,
} from "lucide-react";
import { Logo } from "@/components/layout/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import {
  Dialog,
  DialogContent,
  DialogTitle,
  DialogDescription,
} from "@/components/ui/dialog";
import { authRequest, type AuthContext } from "@/lib/central-auth";
type Row = Record<string, unknown>;
type Data = {
  items?: Row[];
  record?: Row;
  stats?: Record<string, number>;
  total?: number;
  page?: number;
  pageSize?: number;
  context?: AuthContext;
  profile?: Row;
  events?: Row[];
  sessions?: Row[];
  memberships?: Row[];
  identifiers?: Row[];
  history?: Row[];
  notifications?: Row[];
  createdAt?: string;
};
type Bootstrap = {
  context: AuthContext;
  permissions: string[];
  unread: number;
  databaseEnvironment: string;
  phase3?: boolean;
};
const internal: [string, string, string][] = [
  ["overview", "Overview", "platform.internal.view"],
  ["recovery", "Recovery Reviews", "platform.recovery.review"],
  ["website", "Website Management", "soon"],
  ["portfolio", "Portfolio Management", "soon"],
  ["crm", "Internal CRM", "soon"],
  ["inbox", "Internal Inbox", "soon"],
  ["tasks", "Internal Task Manager", "soon"],
  ["activities", "Activities", "platform.account.self"],
  ["notifications", "Notifications", "platform.account.self"],
  ["profile", "My Profile", "platform.account.self"],
  ["security-settings", "Security", "platform.account.self"],
];
const products: [string, string, string][] = [
  ["overview", "Overview", "platform.subscribers.view"],
  ["subscribers", "Customers", "platform.subscribers.view"],
  ["complimentary", "Complimentary Access", "platform.complimentary.manage"],
  ["testing", "Product Testing", "platform.testing.manage"],
  ["mock-purchases", "Development Purchases", "platform.subscribers.view"],
  ["businesses", "Businesses", "platform.businesses.view"],
  ["members", "Business Members", "platform.subscribers.view"],
  ["invitations", "Owner Invitations", "platform.invitations.manage"],
  ["catalogue", "Product Catalogue", "platform.catalogue.manage"],
  ["accounts", "Account Administration", "platform.subscribers.manage"],
  ["recovery", "Account Recovery", "platform.recovery.manage"],
  ["security", "Security Monitoring", "platform.security.view"],
  ["legacy", "Legacy Authority Review", "platform.legacy.review"],
  ["audit", "Audit Logs", "platform.audit.view"],
  ["notifications", "Notifications", "platform.account.self"],
  ["profile", "My Profile", "platform.account.self"],
  ["security-settings", "Security", "platform.account.self"],
  ["subscriptions", "Subscriptions", "soon"],
  ["payments", "Payments", "soon"],
  ["change-requests", "Business Change Requests", "soon"],
  ["investigations", "Investigations", "soon"],
  ["evidence", "Evidence Management", "soon"],
];
const readable = (value: unknown): string =>
  value === null || value === undefined
    ? " - "
    : typeof value === "object"
      ? JSON.stringify(value)
      : String(value);
const title = (key: string) =>
  key
    .replace(/([a-z])([A-Z])/g, "$1 $2")
    .replace(/_/g, " ")
    .replace(/\bmfa\b/gi, "two-factor authentication")
    .replace(/\b\w/g, (c) => c.toUpperCase());
const columns: Record<string, string[]> = {
  "mock-purchases": [
    "id",
    "status",
    "customer_name",
    "email",
    "order_id",
    "payment_attempts",
    "reconciliation_status",
    "onboarding_state",
    "latest_audit_event",
    "verified_at",
    "password_set_at",
    "completed_at",
    "business_id",
    "subscription_status",
    "expires_at",
    "delivery_status",
    "delivery_transport",
    "delivery_accepted_at",
    "attempts",
  ],
  subscribers: [
    "id",
    "name",
    "contact_email",
    "status",
    "verified_at",
    "mfa_enrolled",
    "created_at",
  ],
  accounts: ["id", "name", "contact_email", "status", "mfa_enrolled"],
  businesses: [
    "id",
    "name",
    "business_type",
    "namespace",
    "main_owner",
    "status",
    "onboarding_status",
    "membership_count",
  ],
  members: ["id", "name", "business_name", "role", "status"],
  invitations: [
    "name",
    "recipient",
    "role",
    "issuer_id",
    "created_at",
    "expires_at",
    "status",
    "delivery_status",
    "delivery_mode",
    "attempts",
  ],
  catalogue: [
    "name",
    "slug",
    "lifecycle",
    "visible",
    "display_order",
    "operational",
  ],
  security: [
    "created_at",
    "name",
    "event",
    "result",
    "business_id",
    "correlation_id",
  ],
  legacy: ["user_id", "name", "reason", "status", "sourceRelationships"],
  audit: [
    "created_at",
    "actor_name",
    "actor_role",
    "action",
    "target_type",
    "target_id",
    "reason",
    "outcome",
  ],
  activities: [
    "created_at",
    "actor_name",
    "action",
    "target_type",
    "target_id",
    "reason",
  ],
};
export function AdministrationPage({
  family,
}: {
  family: "internal" | "products";
}) {
  const [bootstrap, setBootstrap] = useState<Bootstrap>();
  const [data, setData] = useState<Data>();
  const [error, setError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [mobile, setMobile] = useState(false);
  const [collapsed, setCollapsed] = useState(false);
  const [dialog, setDialog] = useState<{
    kind: string;
    row?: Row | undefined;
  }>();
  const location = useLocation();
  const query = new URLSearchParams(location.searchStr);
  const view = query.get("view") ?? "overview";
  const record = query.get("record");
  const nav = family === "internal" ? internal : products;
  const selected = nav.find((n) => n[0] === view);
  const base = "/admin/" + family;
  const load = useCallback(async () => {
    const b = await authRequest<Bootstrap>("/administration/bootstrap");
    if (b.context.platformRole !== family + "_admin")
      throw new Error(
        "Your administrative role does not permit this dashboard.",
      );
    setBootstrap(b);
    if (view === "security-settings") {
      setData({});
      return;
    }
    if (selected?.[2] === "soon") {
      setData({});
      return;
    }
    if (!selected || !b.permissions.includes(selected[2]))
      throw new Error("This feature is not authorized.");
    if (["testing", "complimentary"].includes(view)) {
      setData({});
      return;
    }
    let endpoint =
      view === "overview"
        ? "/administration/" + family + "/overview"
        : view === "accounts"
          ? "/administration/subscribers"
          : "/administration/" + view;
    if (record && ["subscribers", "businesses", "accounts"].includes(view))
      endpoint += "/" + encodeURIComponent(record);
    const params = new URLSearchParams(window.location.search);
    params.delete("view");
    params.delete("record");
    setData(
      await authRequest<Data>(
        endpoint + (params.size ? "?" + params.toString() : ""),
      ),
    );
  }, [family, view, record, selected]);
  useEffect(() => {
    setData(undefined);
    setError("");
    load().catch((e) => setError(e.message));
  }, [load]);
  async function mutation(path: string, body: Record<string, unknown>) {
    setBusy(true);
    setMessage("");
    try {
      const result = await authRequest<{ message: string }>(path, body);
      setMessage(result.message);
      setDialog(undefined);
      await load();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Request failed.");
    } finally {
      setBusy(false);
    }
  }
  function values(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    return Object.fromEntries(new FormData(e.currentTarget));
  }
  function link(section: string, id?: unknown) {
    return (
      base +
      "?view=" +
      section +
      (id ? "&record=" + encodeURIComponent(String(id)) : "")
    );
  }
  const navigation = (
    <nav aria-label="Administration" className="space-y-1">
      {nav
        .filter(([key]) => key !== "mock-purchases" || bootstrap?.phase3)
        .map(([key, label, permission]) => (
          <a
            key={key}
            href={permission === "soon" ? link(key) : link(key)}
            aria-current={key === view ? "page" : undefined}
            aria-label={label}
            title={label}
            className={`flex min-h-10 items-center justify-between gap-2 rounded-lg px-3 py-2 text-sm transition-colors ${key === view ? "bg-orange-500/20 text-orange-200" : "text-slate-300 hover:bg-white/10"} ${permission !== "soon" && bootstrap && !bootstrap.permissions.includes(permission) ? "hidden" : ""}`}
          >
            <span>{collapsed ? label.slice(0, 2) : label}</span>
            {permission === "soon" && !collapsed && (
              <span className="text-[10px] text-slate-400">Soon</span>
            )}
          </a>
        ))}
    </nav>
  );
  if (!bootstrap && error)
    return (
      <main className="mx-auto max-w-xl p-8">
        <h1 className="text-2xl font-semibold">
          Administrative access unavailable
        </h1>
        <p role="alert" className="my-5">
          {error}
        </p>
        <a href="/login" className="text-primary underline">
          Sign in
        </a>
      </main>
    );
  return (
    <div className="min-h-dvh bg-slate-50 text-slate-900">
      <aside
        className={`fixed inset-y-0 left-0 z-30 hidden overflow-y-auto bg-[#101b33] p-4 lg:block ${collapsed ? "w-24" : "w-64"}`}
      >
        <Logo variant="dark-background" compact={collapsed} />
        <p className="mb-5 mt-4 text-xs font-semibold uppercase tracking-wider text-slate-400">
          {collapsed
            ? "Admin"
            : family === "internal"
              ? "Internal Administration"
              : "Products Administration"}
        </p>
        {navigation}
        <Button
          variant="ghost"
          onClick={() => setCollapsed(!collapsed)}
          className="mt-6 text-white"
          aria-label={collapsed ? "Expand sidebar" : "Collapse sidebar"}
        >
          {collapsed ? <ChevronRight /> : <ChevronLeft />}
        </Button>
      </aside>
      <div className={collapsed ? "lg:pl-24" : "lg:pl-64"}>
        <header className="sticky top-0 z-20 flex min-h-20 flex-wrap items-center justify-between gap-3 border-b bg-white px-4 py-3 sm:px-8">
          <div className="flex items-center gap-3">
            <Button
              variant="outline"
              className="lg:hidden"
              onClick={() => setMobile(true)}
              aria-label="Open navigation"
            >
              <Menu size={20} />
            </Button>
            <span className="text-sm text-slate-500">
              Blitz / {family === "internal" ? "Internal" : "Products"} /{" "}
              <strong className="text-slate-900">
                {selected?.[1] ?? "Unavailable"}
              </strong>
            </span>
          </div>
          <div className="flex items-center gap-3">
            <a
              className="relative rounded-lg border p-2"
              href={link("notifications")}
              aria-label={`Notifications, ${bootstrap?.unread ?? 0} unread`}
            >
              <Bell size={18} />
              {!!bootstrap?.unread && (
                <span className="absolute -right-1 -top-2 rounded-full bg-orange-600 px-1.5 text-xs text-white">
                  {bootstrap.unread}
                </span>
              )}
            </a>
            {bootstrap && (
              <AuthenticatedAccountMenu
                context={bootstrap.context}
                profileHref={link("profile")}
              />
            )}
          </div>
        </header>
        <main className="min-w-0 space-y-6 px-4 py-6 sm:px-8">
          <header>
            <p className="text-xs font-semibold uppercase tracking-wider text-orange-700">
              {family === "internal"
                ? "Company workspace"
                : "Platform operations"}
            </p>
            <h1 className="mt-2 text-2xl font-semibold sm:text-3xl">
              {selected?.[1] ?? "Unavailable"}
            </h1>
            <p className="mt-2 text-sm text-slate-500">
              {family === "internal"
                ? "Your authorized internal workspace."
                : "Registration and account administration. Subscriber operational data remains restricted."}
            </p>
          </header>
          {error && (
            <div
              role="alert"
              className="rounded-xl border border-red-200 bg-red-50 p-4"
            >
              {error}
            </div>
          )}
          {message && (
            <div
              role="status"
              className="rounded-xl border border-orange-200 bg-orange-50 p-4"
            >
              {message}
            </div>
          )}
          {!data && !error && (
            <div
              role="status"
              className="animate-pulse rounded-xl border bg-white p-8"
            >
              Loading authorized records...
            </div>
          )}
          {selected?.[2] === "soon" && (
            <Empty
              heading="Coming Soon"
              text="This module is unavailable. No operational actions are enabled."
            />
          )}
          {view === "security-settings" && (
            <Empty
              heading="Personal account security"
              text="Manage your password, authenticator, recovery codes and active devices."
            >
              <a href="/account/security" className="text-primary underline">
                Open security settings
              </a>
            </Empty>
          )}
          {data && view === "recovery" && (
            <>
              <RecoveryManagement
                items={data.items ?? []}
                internal={family === "internal"}
                reload={load}
                filterStatus={query.get("status") ?? "open"}
              />
              <Pagination data={data} query={query} />
            </>
          )}
          {data && view === "testing" && family === "products" && (
            <AdminTestingPanel />
          )}
          {data && view === "complimentary" && family === "products" && (
            <ComplimentaryCustomers />
          )}
          {data &&
            view === "subscribers" &&
            family === "products" &&
            bootstrap?.permissions.includes(
              "platform.complimentary.manage",
            ) && (
              <a
                href={link("complimentary")}
                className="inline-flex rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white"
              >
                Add Customer
              </a>
            )}
          {data && view === "overview" && family === "products" && (
            <>
              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
                {Object.entries(data.stats ?? {}).map(([key, value], i) => (
                  <article
                    key={key}
                    className="rounded-xl border border-slate-200 bg-white p-5 shadow-sm"
                  >
                    <div className="mb-3 flex items-center justify-between text-xs font-medium text-slate-500">
                      <span>{title(key)}</span>
                      {i % 3 === 0 ? (
                        <Users size={17} />
                      ) : i % 3 === 1 ? (
                        <Building2 size={17} />
                      ) : (
                        <LayoutDashboard size={17} />
                      )}
                    </div>
                    <p className="text-3xl font-semibold tabular-nums">
                      {value}
                    </p>
                  </article>
                ))}
              </div>
              <Empty
                heading="Six planned products. No launched applications."
                text="Catalogue visibility never enables unfinished products, subscriptions or payments."
              />
            </>
          )}
          {data && view === "overview" && family === "internal" && (
            <>
              <div className="grid gap-4 md:grid-cols-3">
                <Metric
                  label="Account status"
                  value={bootstrap?.context.accountStatus ?? ""}
                />
                <Metric
                  label="Authentication assurance"
                  value={
                    bootstrap?.context.assurance === "password+trusted_device"
                      ? "Password + trusted device"
                      : "Password + two-factor authentication"
                  }
                />
                <Metric
                  label="Active personal sessions"
                  value={String(data.sessions?.length ?? 0)}
                />
              </div>
              <section className="rounded-xl border bg-white p-6">
                <h2 className="text-lg font-semibold">
                  Your administrative identity
                </h2>
                <p className="mt-3 break-words">
                  {bootstrap?.context.identifier}
                </p>
                <p className="mt-2 text-sm text-slate-500">
                  Contact verification:{" "}
                  {bootstrap?.context.emailVerified
                    ? "Verified email link"
                    : "Development provisioning  -  mailbox not verified"}
                </p>
                <p className="mt-2 text-sm">Created {data.createdAt}</p>
              </section>
              <RecordTable
                rows={data.events ?? []}
                fields={["created_at", "event", "result"]}
              />
            </>
          )}
          {data &&
            [
              "subscribers",
              "mock-purchases",
              "accounts",
              "businesses",
              "members",
              "invitations",
              "security",
              "legacy",
              "audit",
              "activities",
            ].includes(view) &&
            !record && (
              <>
                <form
                  method="get"
                  className="flex flex-wrap items-end gap-3 rounded-xl border bg-white p-4"
                >
                  <input type="hidden" name="view" value={view} />
                  <div className="min-w-40 flex-1">
                    <Label htmlFor="search">Search</Label>
                    <div className="relative mt-2">
                      <Search
                        className="absolute left-3 top-3 text-slate-400"
                        size={16}
                      />
                      <Input
                        id="search"
                        name="q"
                        defaultValue={query.get("q") ?? ""}
                        className="pl-9"
                      />
                    </div>
                  </div>
                  {[
                    "subscribers",
                    "accounts",
                    "businesses",
                    "members",
                  ].includes(view) && (
                    <Filter
                      name="status"
                      options={[
                        "active",
                        "pending",
                        "suspended",
                        "removed",
                        "legacy_review",
                      ]}
                    />
                  )}{" "}
                  {["subscribers", "accounts", "members"].includes(view) && (
                    <>
                      <Filter
                        name="role"
                        options={["main_owner", "co_owner", "manager", "staff"]}
                      />
                      <div>
                        <Label htmlFor="business-filter">Business ID</Label>
                        <Input
                          id="business-filter"
                          name="business"
                          className="mt-2 w-32"
                          defaultValue={query.get("business") ?? ""}
                        />
                      </div>
                    </>
                  )}
                  {["subscribers", "accounts"].includes(view) && (
                    <Filter
                      name="activation"
                      options={["verified", "unverified"]}
                    />
                  )}{" "}
                  {view === "security" && (
                    <>
                      <div>
                        <Label htmlFor="from-date">From</Label>
                        <Input id="from-date" name="from" type="date" />
                      </div>
                      <div>
                        <Label htmlFor="to-date">To</Label>
                        <Input id="to-date" name="to" type="date" />
                      </div>
                      <div>
                        <Label htmlFor="event-filter">Event category</Label>
                        <Input
                          id="event-filter"
                          name="event"
                          defaultValue={query.get("event") ?? ""}
                        />
                      </div>
                      <Filter name="result" options={["success", "denied"]} />
                    </>
                  )}
                  {view === "mock-purchases" && (
                    <>
                      <Filter
                        name="status"
                        options={["pending", "paid", "failed", "cancelled"]}
                      />
                      <Filter name="sort" options={["newest", "oldest"]} />
                    </>
                  )}
                  <Button type="submit">Apply filters</Button>
                </form>
                {view === "invitations" && (
                  <Button onClick={() => setDialog({ kind: "invite" })}>
                    Invite Main Owner
                  </Button>
                )}
                {view === "mock-purchases" && (
                  <p className="rounded-lg border border-amber-200 bg-amber-50 p-3 text-sm text-amber-950">
                    Development-only mock orders. No funds transferred;
                    simulated amounts are not commercial revenue.
                  </p>
                )}
                <RecordTable
                  rows={data.items ?? []}
                  fields={columns[view] ?? []}
                  actions={(row) => (
                    <div className="flex flex-wrap gap-2">
                      {["subscribers", "accounts", "businesses"].includes(
                        view,
                      ) && (
                        <a
                          className="text-primary underline"
                          href={link(view, row["id"])}
                        >
                          View details
                        </a>
                      )}
                      {view === "invitations" &&
                        row["status"] !== "accepted" &&
                        row["status"] !== "revoked" && (
                          <>
                            <button
                              className="text-primary underline"
                              onClick={() => setDialog({ kind: "resend", row })}
                            >
                              Resend
                            </button>
                            <button
                              className="text-red-700 underline"
                              onClick={() => setDialog({ kind: "revoke", row })}
                            >
                              Revoke
                            </button>
                          </>
                        )}
                      {view === "legacy" && (
                        <Button
                          variant="outline"
                          onClick={() => setDialog({ kind: "review", row })}
                        >
                          Record review
                        </Button>
                      )}
                    </div>
                  )}
                />
                <Pagination data={data} query={query} />
              </>
            )}
          {data?.record && (
            <>
              <a href={link(view)} className="text-sm text-primary underline">
                Back to list
              </a>
              <section className="grid gap-4 rounded-xl border bg-white p-6 sm:grid-cols-2">
                {Object.entries(data.record).map(([k, v]) => (
                  <div key={k} className="min-w-0">
                    <h2 className="text-xs font-semibold uppercase text-slate-500">
                      {title(k)}
                    </h2>
                    <p className="mt-1 break-words">{readable(v)}</p>
                  </div>
                ))}
              </section>
              <div className="flex flex-wrap gap-3">
                {bootstrap?.permissions.includes(
                  view === "businesses"
                    ? "platform.businesses.manage"
                    : "platform.subscribers.manage",
                ) && (
                  <>
                    <Button
                      variant="outline"
                      onClick={() =>
                        setDialog({
                          kind:
                            data.record?.["status"] === "suspended"
                              ? "restore"
                              : "suspend",
                          row: data.record,
                        })
                      }
                    >
                      {data.record["status"] === "suspended"
                        ? "Restore"
                        : "Suspend"}{" "}
                      {view === "businesses" ? "business" : "account"}
                    </Button>
                    {view !== "businesses" && (
                      <Button
                        variant="outline"
                        onClick={() =>
                          setDialog({ kind: "sessions", row: data.record })
                        }
                      >
                        Revoke subscriber sessions
                      </Button>
                    )}
                  </>
                )}
              </div>
              <h2 className="text-lg font-semibold">Business memberships</h2>
              <RecordTable
                rows={data.memberships ?? []}
                fields={["id", "name", "business_id", "role", "status"]}
              />
              {data.identifiers && (
                <>
                  <h2 className="text-lg font-semibold">Login identifiers</h2>
                  <RecordTable
                    rows={data.identifiers}
                    fields={["identifier", "kind", "status", "membership_id"]}
                  />
                </>
              )}
              <h2 className="text-lg font-semibold">Administrative history</h2>
              <RecordTable
                rows={data.history ?? []}
                fields={["created_at", "actor_id", "action", "reason"]}
              />
            </>
          )}
          {data && view === "catalogue" && (
            <div className="grid gap-5 md:grid-cols-2 xl:grid-cols-3">
              {data.items?.map((row) => (
                <article
                  key={String(row["product_id"])}
                  className="space-y-4 rounded-xl border bg-white p-6"
                >
                  <span className="rounded bg-orange-50 px-2 py-1 text-xs font-semibold text-orange-700">
                    {title(String(row["lifecycle"]))}
                  </span>
                  <h2 className="text-xl font-semibold">
                    {String(row["name"])}
                  </h2>
                  <p className="text-sm text-slate-500">
                    {String(row["description"])}
                  </p>
                  <p className="text-xs">Operational access: unavailable</p>
                  <Button
                    variant="outline"
                    onClick={() => setDialog({ kind: "catalogue", row })}
                  >
                    Edit catalogue metadata
                  </Button>
                </article>
              ))}
            </div>
          )}
          {data && view === "notifications" && (
            <>
              <Button
                variant="outline"
                onClick={() =>
                  mutation("/administration/notifications", { id: "all" })
                }
              >
                Mark all as read
              </Button>
              {!data.items?.length && (
                <Empty
                  heading="No notifications"
                  text="Account and platform notifications will appear here."
                />
              )}
              {data.items?.map((row) => (
                <article
                  key={String(row["id"])}
                  className={`rounded-xl border bg-white p-5 ${row["read_at"] ? "" : "border-l-4 border-l-orange-500"}`}
                >
                  <h2 className="font-semibold">{String(row["title"])}</h2>
                  <p className="my-2 text-sm text-slate-500">
                    {String(row["body"]).replace(
                      /\bmfa\b/gi,
                      "two-factor authentication",
                    )}
                  </p>
                  <p className="text-xs">{String(row["created_at"])}</p>
                  {!row["read_at"] && (
                    <Button
                      variant="ghost"
                      onClick={() =>
                        mutation("/administration/notifications", {
                          id: row["id"],
                        })
                      }
                    >
                      Mark as read
                    </Button>
                  )}
                </article>
              ))}
              <Pagination data={data} query={query} />
            </>
          )}
          {data?.profile && view === "profile" && (
            <form
              className="max-w-2xl space-y-5 rounded-xl border bg-white p-6"
              onSubmit={(e) => mutation("/administration/profile", values(e))}
            >
              <div>
                <Label htmlFor="profile-name">Full name</Label>
                <Input
                  id="profile-name"
                  name="name"
                  defaultValue={String(data.profile["name"])}
                  maxLength={120}
                  required
                />
              </div>
              <div>
                <Label htmlFor="profile-phone">Contact phone</Label>
                <Input
                  id="profile-phone"
                  name="phone"
                  defaultValue={String(data.profile["phone"] ?? "")}
                  maxLength={40}
                />
              </div>
              <p className="break-words text-sm">
                Protected contact: {String(data.profile["email"])}
              </p>
              <p className="text-sm">
                {data.profile["verified_at"]
                  ? "Email verified"
                  : "Development provisioning; real mailbox ownership has not been verified."}
              </p>
              <Button disabled={busy}>Save profile</Button>
              <a
                className="ml-3 text-sm text-primary underline"
                href="/account/security"
              >
                Password and two-factor authentication
              </a>
            </form>
          )}
        </main>
      </div>
      <Dialog open={mobile} onOpenChange={setMobile}>
        <DialogContent className="max-h-[90dvh] overflow-y-auto border-slate-700 bg-[#101b33] text-white">
          <Logo variant="dark-background" />
          <DialogTitle>Administration navigation</DialogTitle>
          <DialogDescription className="text-slate-300">
            Authorized workspace modules
          </DialogDescription>
          {navigation}
        </DialogContent>
      </Dialog>
      <Dialog
        open={!!dialog}
        onOpenChange={(open) => {
          if (!open) setDialog(undefined);
        }}
      >
        <DialogContent className="max-h-[90dvh] overflow-y-auto">
          <DialogTitle>{title(dialog?.kind ?? "Action")}</DialogTitle>
          <DialogDescription>
            Changes are authorized on the server and recorded with your
            identity. Sensitive actions require recent two-factor
            authentication.
          </DialogDescription>
          <p className="text-sm">
            <a href="/account/security" className="text-primary underline">
              Confirm identity in Security
            </a>{" "}
            if requested.
          </p>
          <form
            className="space-y-4"
            onSubmit={(e) => {
              const v = values(e);
              const row = dialog?.row;
              switch (dialog?.kind) {
                case "invite":
                  mutation("/administration/invitations", v);
                  break;
                case "suspend":
                case "restore":
                  mutation(
                    "/administration/" +
                      (view === "businesses" ? "businesses" : "subscribers") +
                      "/" +
                      row?.["id"] +
                      "/status",
                    { ...v, action: dialog.kind },
                  );
                  break;
                case "sessions":
                  mutation(
                    "/administration/subscribers/" + row?.["id"] + "/sessions",
                    {
                      ...v,
                      ...(v["membershipId"] ? {} : { membershipId: null }),
                    },
                  );
                  break;
                case "resend":
                case "revoke":
                  mutation("/administration/invitations/" + row?.["id"], {
                    ...v,
                    action: dialog.kind,
                  });
                  break;
                case "review":
                  mutation("/administration/legacy/" + row?.["user_id"], v);
                  break;
                case "catalogue":
                  mutation("/administration/catalogue/" + row?.["product_id"], {
                    ...v,
                    displayOrder: Number(v["displayOrder"]),
                    visible: v["visible"] === "on",
                  });
                  break;
              }
            }}
          >
            {dialog?.kind === "invite" && (
              <>
                {[
                  "name",
                  "contactEmail",
                  "phone",
                  "businessNameHint",
                  "reference",
                ].map((key) => (
                  <div key={key}>
                    <Label htmlFor={"invite-" + key}>{title(key)}</Label>
                    <Input
                      id={"invite-" + key}
                      name={key}
                      type={key === "contactEmail" ? "email" : "text"}
                      required={["name", "contactEmail"].includes(key)}
                      maxLength={
                        key === "contactEmail"
                          ? 254
                          : key === "phone"
                            ? 40
                            : 120
                      }
                    />
                  </div>
                ))}
                <p className="text-sm text-slate-500">
                  Creates a pending owner identity only. No existing business
                  can be claimed and no workspace is created.
                </p>
              </>
            )}
            {dialog?.kind === "sessions" && (
              <div>
                <Label htmlFor="membership-revoke">
                  Membership ID (optional)
                </Label>
                <Input id="membership-revoke" name="membershipId" />
                <p className="mt-2 text-sm">
                  Leave empty to sign out every device for this subscriber. A
                  membership ID limits revocation to that business context.
                </p>
              </div>
            )}
            {dialog?.kind === "review" && (
              <Filter
                name="status"
                options={["pending", "quarantined", "reviewed_no_grant"]}
                required
              />
            )}
            {dialog?.kind === "catalogue" && (
              <>
                <Label htmlFor="catalogue-name">Name</Label>
                <Input
                  id="catalogue-name"
                  name="name"
                  defaultValue={String(dialog.row?.["name"])}
                  required
                  maxLength={120}
                />
                <Label htmlFor="catalogue-description">Description</Label>
                <Input
                  id="catalogue-description"
                  name="description"
                  defaultValue={String(dialog.row?.["description"])}
                  required
                  maxLength={500}
                />
                <Filter
                  name="lifecycle"
                  options={[
                    "coming_soon",
                    "not_launched",
                    "maintenance",
                    "disabled",
                  ]}
                  required
                />
                <Label htmlFor="display-order">Display order</Label>
                <Input
                  id="display-order"
                  type="number"
                  min={0}
                  max={100}
                  name="displayOrder"
                  defaultValue={String(dialog.row?.["display_order"])}
                  required
                />
                <label className="flex items-center gap-2">
                  <input
                    type="checkbox"
                    name="visible"
                    defaultChecked={Boolean(dialog.row?.["visible"])}
                  />
                  Visible in catalogue
                </label>
                <p className="text-sm">
                  Technical availability remains disabled.
                </p>
              </>
            )}
            <div>
              <Label htmlFor="action-reason">Reason</Label>
              <textarea
                id="action-reason"
                name="reason"
                required
                maxLength={1000}
                className="mt-2 min-h-24 w-full rounded-lg border bg-white p-3"
              />
            </div>
            <Button disabled={busy} className="w-full">
              {busy ? "Saving - " : "Confirm action"}
            </Button>
          </form>
        </DialogContent>
      </Dialog>
    </div>
  );
}
function Metric({ label, value }: { label: string; value: string }) {
  return (
    <article className="rounded-xl border bg-white p-5">
      <ShieldCheck className="mb-3 text-orange-600" size={20} />
      <h2 className="text-xs font-semibold text-slate-500">{label}</h2>
      <p className="mt-2 text-xl font-semibold">{value}</p>
    </article>
  );
}
function Empty({
  heading,
  text,
  children,
}: {
  heading: string;
  text: string;
  children?: React.ReactNode;
}) {
  return (
    <section className="rounded-xl border border-dashed bg-white p-8">
      <h2 className="font-semibold">{heading}</h2>
      <p className="my-3 max-w-3xl text-sm leading-6 text-slate-500">{text}</p>
      {children}
    </section>
  );
}
function Filter({
  name,
  options,
  required = false,
}: {
  name: string;
  options: string[];
  required?: boolean;
}) {
  return (
    <div>
      <Label htmlFor={"filter-" + name}>{title(name)}</Label>
      <select
        id={"filter-" + name}
        name={name}
        required={required}
        defaultValue={
          typeof window === "undefined"
            ? ""
            : (new URLSearchParams(window.location.search).get(name) ?? "")
        }
        className="mt-2 block h-10 max-w-full rounded-md border bg-white px-3 text-sm"
      >
        {!required && <option value="">All</option>}
        {options.map((v) => (
          <option key={v} value={v}>
            {title(v)}
          </option>
        ))}
      </select>
    </div>
  );
}
function RecordTable({
  rows,
  fields,
  actions,
}: {
  rows: Row[];
  fields: string[];
  actions?: (row: Row) => React.ReactNode;
}) {
  if (!rows.length)
    return (
      <Empty
        heading="No records"
        text="No authorized records match this view. Try adjusting the filters."
      />
    );
  return (
    <div
      className="max-w-full overflow-x-auto rounded-xl border bg-white"
      tabIndex={0}
      role="region"
      aria-label="Records table"
    >
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="bg-slate-100 text-xs uppercase text-slate-500">
          <tr>
            {fields.map((f) => (
              <th key={f} className="whitespace-nowrap px-4 py-3 font-semibold">
                {title(f)}
              </th>
            ))}
            {actions && <th className="px-4 py-3">Actions</th>}
          </tr>
        </thead>
        <tbody className="divide-y">
          {rows.map((row, i) => (
            <tr
              key={String(row["id"] ?? row["user_id"] ?? i)}
              className="align-top hover:bg-slate-50"
            >
              {fields.map((f) => (
                <td key={f} className="max-w-xs break-words px-4 py-4">
                  {f === "event" ? title(readable(row[f])) : readable(row[f])}
                </td>
              ))}
              {actions && (
                <td className="min-w-32 px-4 py-4">{actions(row)}</td>
              )}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
function Pagination({ data, query }: { data: Data; query: URLSearchParams }) {
  if (data.total === undefined) return null;
  const page = data.page ?? 1;
  const pages = Math.max(1, Math.ceil(data.total / (data.pageSize ?? 20)));
  const href = (n: number) => {
    const p = new URLSearchParams(query);
    p.set("page", String(n));
    return "?" + p;
  };
  return (
    <div className="flex flex-wrap items-center justify-between gap-3 text-sm text-slate-500">
      <span>
        {data.total} records - Page {page} of {pages}
      </span>
      <div className="flex gap-4">
        {page > 1 && (
          <a href={href(page - 1)} className="text-primary underline">
            Previous
          </a>
        )}
        {page < pages && (
          <a href={href(page + 1)} className="text-primary underline">
            Next
          </a>
        )}
      </div>
    </div>
  );
}
