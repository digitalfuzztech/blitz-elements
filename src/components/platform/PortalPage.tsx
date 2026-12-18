import { Link } from "@tanstack/react-router";
import { Logo } from "@/components/layout/Logo";
import { Icon } from "@/components/common/Icon";
import { Button } from "@/components/ui/button";
import { AccountMenu } from "./AccountMenu";
import {
  productCatalog,
  productAppPath,
  type ProductLifecycle,
} from "@/lib/product-catalog";
import { routes } from "@/lib/routes";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { api, type SessionData } from "@/lib/api";
import { useAccount } from "./useAccount";
import { AccountSettings } from "./AccountSettings";

export function PortalPage() {
  const account = useAccount();
  if (account.data?.available && account.data.access.status === "authenticated")
    return <ConnectedPortal />;
  return (
    <div className="min-h-dvh bg-surface">
      <header className="border-b border-border bg-card">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-4 px-5 py-5">
          <Logo />
          <AccountMenu />
        </div>
      </header>
      <main
        id="main"
        className="mx-auto max-w-6xl space-y-8 px-5 py-8 sm:py-12"
      >
        <header>
          <p className="mb-2 text-xs font-semibold tracking-wide text-primary uppercase">
            Blitz Elements Customer Portal
          </p>
          <h1 className="text-3xl font-semibold">My Products</h1>
          <p className="mt-3 text-sm text-muted-foreground">
            One Blitz Elements account. Access to the products you are entitled
            to use.
          </p>
        </header>
        <section
          aria-labelledby="access-heading"
          className="rounded-xl border border-border bg-card p-6 sm:p-8"
        >
          <h2 id="access-heading" className="text-lg font-semibold">
            Product access is unavailable
          </h2>
          <p
            role="note"
            className="mt-3 max-w-2xl text-sm leading-relaxed text-muted-foreground"
          >
            Authentication, payments, and entitlements are not connected. Your
            identity and purchased products cannot be verified. No account
            records or product access are displayed here.
          </p>
          <Button asChild variant="outline" className="mt-5">
            <Link to={routes.login}>Login information</Link>
          </Button>
        </section>
        <section aria-labelledby="discover-heading">
          <h2 id="discover-heading" className="text-xl font-semibold">
            Discover Products
          </h2>
          <p className="mt-2 text-sm text-muted-foreground">
            Public catalog previews. Purchase, entitlement, and availability
            status are unverified.
          </p>
          <div className="mt-5 grid gap-5 md:grid-cols-2">
            {productCatalog.map((product) => (
              <article
                key={product.id}
                className="rounded-xl border border-border bg-card p-6"
              >
                <span className="grid h-11 w-11 place-items-center rounded-xl bg-accent text-primary">
                  <Icon name={product.icon} className="h-5 w-5" />
                </span>
                <h3 className="mt-4 text-lg font-semibold">{product.name}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {product.description}
                </p>
                <p className="mt-4 text-xs text-muted-foreground">
                  {product.operational
                    ? "Entitlement status unavailable"
                    : "Under development · not available for purchase"}
                </p>
                <Button
                  disabled
                  className="mt-4"
                  aria-label={`Open ${product.name} — access unavailable`}
                >
                  Open Product
                </Button>
                <Link
                  to="/products"
                  className="ml-4 inline-flex rounded-sm text-sm text-primary underline"
                >
                  Explore products
                </Link>
              </article>
            ))}
          </div>
        </section>
        <section id="account" aria-labelledby="account-heading">
          <h2 id="account-heading" className="text-xl font-semibold">
            Your Blitz Elements account
          </h2>
          <div className="mt-5 grid gap-4 sm:grid-cols-2">
            {[
              {
                title: "Profile and security",
                description:
                  "Central account details and security settings will apply across all your products.",
              },
              {
                title: "Orders and subscriptions",
                description:
                  "Verified purchases, billing history, and renewal options will appear when the payment service is connected.",
              },
            ].map((item) => (
              <article
                key={item.title}
                className="rounded-xl border border-border bg-card p-6"
              >
                <h3 className="text-base font-semibold">{item.title}</h3>
                <p className="mt-2 text-sm leading-relaxed text-muted-foreground">
                  {item.description}
                </p>
                <Button disabled variant="outline" className="mt-4">
                  Unavailable
                </Button>
              </article>
            ))}
          </div>
        </section>
        <p className="text-sm text-muted-foreground">
          Need help?{" "}
          <Link to="/contact" className="rounded-sm text-primary underline">
            Contact Blitz Elements
          </Link>
        </p>
      </main>
    </div>
  );
}

type PortalData = {
  user: { name: string };
  access: Extract<SessionData["access"], { status: "authenticated" }>;
  products: {
    code: string;
    name: string;
    description: string;
    lifecycle: ProductLifecycle;
    enabled: number;
    operational: boolean;
    purchasable: boolean;
  }[];
  plans: {
    id: string;
    product_code: string;
    name: string;
    amount_minor: string;
    currency: string;
  }[];
  orders: {
    id: string;
    product_code: string;
    status: string;
    amount_minor: string;
    currency: string;
  }[];
};
function ConnectedPortal() {
  const query = useQuery({
    queryKey: ["portal"],
    queryFn: () => api<PortalData>("/portal"),
  });
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);
  const [checkoutKeys] = useState(() => new Map<string, string>());
  async function purchase(id: string, businessId?: string) {
    setBusy(true);
    try {
      const key = `${id}:${businessId ?? "new"}`;
      if (!checkoutKeys.has(key)) checkoutKeys.set(key, crypto.randomUUID());
      const result = await api<{ url: string }>("/orders", {
        method: "POST",
        data: {
          planId: String(id),
          requestKey: checkoutKeys.get(key),
          ...(businessId ? { businessId } : {}),
        },
      });
      const url = new URL(result.url);
      if (
        url.protocol !== "https:" ||
        !["pay.khalti.com", "test-pay.khalti.com"].includes(url.hostname)
      )
        throw new Error("Invalid checkout URL.");
      window.location.assign(result.url);
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Checkout unavailable.");
    } finally {
      setBusy(false);
    }
  }
  async function reconcile(id: string) {
    setBusy(true);
    try {
      const r = await api<{ status: string }>(`/orders/${id}/reconcile`, {
        method: "POST",
      });
      setMessage(`Verified payment state: ${r.status}`);
      await query.refetch();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Verification unavailable.");
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="min-h-dvh bg-surface">
      <header className="flex justify-between border-b bg-card px-6 py-5">
        <Logo />
        <AccountMenu />
      </header>
      <main id="main" className="mx-auto max-w-6xl space-y-8 px-5 py-10">
        <h1 className="text-3xl font-semibold">My Products</h1>
        {query.isPending && <p role="status">Loading your products…</p>}
        {query.error && <p role="alert">{query.error.message}</p>}
        {message && <p role="status">{message}</p>}
        {query.data && (
          <>
            <p>Welcome, {query.data.user.name}.</p>
            <div className="grid gap-5 md:grid-cols-2">
              {query.data.products.map((p) => {
                const active = query.data.access.entitlements.filter(
                  (g) => g.productId === p.code && g.status === "active",
                );
                const memberships = query.data.access.memberships.filter(
                  (m) =>
                    m.productId === p.code &&
                    active.some((g) => g.businessId === m.businessId),
                );
                const target = productAppPath(p.code);
                const canOpen =
                  p.operational &&
                  !!p.enabled &&
                  p.lifecycle !== "disabled" &&
                  target !== null;
                const previous = query.data!.access.entitlements.filter(
                  (g) => g.productId === p.code,
                );
                return (
                  <article
                    key={p.code}
                    className="rounded-xl border bg-card p-6"
                  >
                    <h2 className="text-xl font-semibold">{p.name}</h2>
                    <p className="mt-2 text-sm text-muted-foreground">
                      {p.description}
                    </p>
                    <p className="my-4 text-sm">
                      {active.length
                        ? "Active entitlement"
                        : previous.some((g) => g.status === "expired")
                          ? "Expired subscription"
                          : "No active entitlement"}
                    </p>
                    <p className="my-3 text-sm text-muted-foreground">
                      {!p.enabled || p.lifecycle === "disabled"
                        ? "Disabled"
                        : p.lifecycle === "available" && p.operational
                          ? "Available"
                          : `Not available for purchase · ${p.lifecycle}`}
                    </p>
                    {canOpen &&
                      memberships.map((m) => (
                        <a
                          className="mr-4 inline-block text-primary underline"
                          key={m.businessId}
                          href={`${target}?business=${m.businessId}`}
                        >
                          Open Product · Business {m.businessId}
                        </a>
                      ))}
                    {canOpen && active.some((g) => g.businessId === null) && (
                      <a
                        href={`/app/task-manager/setup?product=${p.code}`}
                        className="text-primary underline"
                      >
                        Set up product business
                      </a>
                    )}
                    {(!active.length || !canOpen) && (
                      <Button disabled>
                        {canOpen ? "Open Product" : "Not yet available"}
                      </Button>
                    )}
                    {query
                      .data!.plans.filter(
                        (plan) => plan.product_code === p.code,
                      )
                      .map((plan) => (
                        <div key={plan.id}>
                          <Button
                            disabled={busy || !p.purchasable}
                            onClick={() => purchase(plan.id)}
                            className="mt-4"
                          >
                            Buy {plan.name} ·{" "}
                            {(Number(plan.amount_minor) / 100).toFixed(2)}{" "}
                            {plan.currency}
                          </Button>
                          {query
                            .data!.access.memberships.filter(
                              (m) =>
                                m.productId === p.code && m.role === "owner",
                            )
                            .map((m) => (
                              <Button
                                key={m.businessId}
                                variant="outline"
                                disabled={busy || !p.purchasable}
                                onClick={() => purchase(plan.id, m.businessId)}
                                className="mt-4 ml-2"
                              >
                                Renew business {m.businessId}
                              </Button>
                            ))}
                        </div>
                      ))}
                  </article>
                );
              })}
            </div>
            <section className="rounded-xl border bg-card p-6">
              <h2 className="text-xl font-semibold">
                Orders and subscriptions
              </h2>
              {query.data.orders.length === 0 ? (
                <p className="mt-3">No orders.</p>
              ) : (
                query.data.orders.map((o) => (
                  <div
                    key={o.id}
                    className="flex flex-wrap items-center justify-between gap-3 border-b py-3"
                  >
                    <span>
                      Order {o.id} · {o.product_code} · {o.status} ·{" "}
                      {(Number(o.amount_minor) / 100).toFixed(2)} {o.currency}
                    </span>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => reconcile(o.id)}
                    >
                      Verify payment status
                    </Button>
                  </div>
                ))
              )}
            </section>
            <AccountSettings />
          </>
        )}
      </main>
    </div>
  );
}
