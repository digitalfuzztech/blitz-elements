import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import {
  ArrowRight,
  Check,
  ShieldCheck,
  Building2,
  CreditCard,
  LockKeyhole,
  RefreshCw,
} from "lucide-react";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { PasswordInput } from "@/components/ui/password-input";
import { HeaderBrand } from "@/components/layout/Logo";
import { authRequest, type AuthState } from "@/lib/central-auth";
import { businessIndustries, businessNiches } from "@/lib/business-industries";
import { CountryPhone, SearchChoice } from "./InternationalFields";
import { internationalPhone } from "@/lib/international-phone";

type Plan = {
  product_code: string;
  expected_expiry?: string;
  id: string;
  product_name: string;
  plan_name: string;
  amount_minor: number;
  currency: string;
  duration_days: number;
  features: string[];
  limits: {
    limit_code: string;
    limit_state: string;
    limit_value: string | null;
  }[];
  label: string;
};
type Order = {
  emailKind?: "registration" | "confirmation";
  email: string;
  delivery: { state: string; transport?: string | null } | null;
  communications?: { kind: string; state: string; transport?: string | null }[];
  expectedExpiry: string;
  id: string;
  status: string;
  snapshot: Plan;
  createdAt: string;
  mock: true;
};
type Draft = {
  name: string;
  industry: string;
  address: string;
  businessEmail: string;
  businessPhone: string;
  country?: string;
  phoneCountry?: string;
  customIndustry?: string;
};
type Setup = {
  state: string;
  personalEmail: string;
  name: string;
  passwordSet: boolean;
  draft: Partial<Draft>;
  logo: string | null;
  businessId: string | null;
  expiresAt: string;
  reference: string;
  snapshot: Plan;
};
type Dashboard = Setup & {
  securityEvents: { event: string; result: string; created_at: string }[];
  registrationDelivery: {
    status: string;
    attempts: number;
    transport?: string;
    accepted_at?: string | null;
  } | null;
  business: {
    name: string;
    business_type: string;
    namespace: string;
    address: string;
    contact_email: string;
    contact_phone: string;
  };
  activities: { event: string; created_at: string }[];
  purchases: {
    id: string;
    status: string;
    created_at: string;
    expires_at: string;
    subscription_status: string;
    snapshot: string;
  }[];
};
function deliveryMessage(kind: string, delivery: Order["delivery"]) {
  const label =
    kind === "confirmation"
      ? "Purchase confirmation"
      : "Verification and temporary account credentials";
  if (!delivery)
    return `${label}: delivery is not recorded. Request delivery again; your purchase is unchanged.`;
  if (delivery.state === "smtp_accepted")
    return `${label}: accepted by the email server. Check your inbox and spam folder; inbox receipt has not been confirmed.`;
  if (delivery.state === "local_capture")
    return `${label}: captured privately on this computer, not sent externally. External mail is disabled for this environment. Contact the local operator if you expected mailbox delivery, then request delivery again. Do not purchase again.`;
  if (delivery.state === "permanently_failed")
    return `${label}: delivery failed or expired. Request delivery again; your purchase remains recorded.`;
  if (delivery.state === "delivery_recorded")
    return `${label}: processing was recorded without SMTP acceptance evidence. Request fresh delivery if needed.`;
  if (delivery.transport === "spool")
    return `${label}: queued for private local capture, not external email. External mail is disabled for this environment.`;
  return `${label}: ${delivery.state === "retry_pending" ? "awaiting a retry" : delivery.state === "processing" ? "processing" : "queued"}; not yet accepted by the email server.`;
}
const money = (p: Plan) =>
  new Intl.NumberFormat("en-NP", {
    style: "currency",
    currency: p.currency,
  }).format(p.amount_minor / 100);
const planName = (plan: Plan) =>
  plan.plan_name === "Development test plan"
    ? "Account setup preview"
    : plan.plan_name;
const date = (value: string) =>
  new Date(
    value.includes("T") ? value : value.replace(" ", "T") + "Z",
  ).toLocaleDateString("en", {
    year: "numeric",
    month: "short",
    day: "numeric",
  });
const fieldClass = "mt-2 bg-white";
function Notice() {
  return (
    <p className="flex items-start gap-2 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-950">
      <ShieldCheck className="mt-1 shrink-0" size={17} />
      <span>Development test checkout · no charge</span>
    </p>
  );
}
function useOperation() {
  const [busy, setBusy] = useState(false),
    [error, setError] = useState("");
  const guard = useRef(false);
  const run = useCallback(async (fn: () => Promise<void>) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setError("");
    try {
      await fn();
    } catch (e) {
      setError(e instanceof Error ? e.message : "Please try again.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  }, []);
  return { busy, error, run };
}
function Progress({ step }: { step: number }) {
  return (
    <ol
      aria-label="Purchase progress"
      className="mb-8 grid grid-cols-4 gap-2 text-xs sm:text-sm"
    >
      {["Plan", "Checkout", "Payment", "Confirmation"].map((label, index) => (
        <li
          key={label}
          aria-current={step === index ? "step" : undefined}
          className={`border-t-2 pt-3 ${index <= step ? "border-orange-500 text-orange-800" : "border-slate-200 text-slate-500"}`}
        >
          <span className="mr-1 font-semibold">{index + 1}.</span>
          {label}
        </li>
      ))}
    </ol>
  );
}
function Summary({
  plan,
  expectedExpiry,
}: {
  plan: Plan;
  expectedExpiry?: string | undefined;
}) {
  return (
    <aside className="min-w-0 rounded-2xl bg-[#101b33] p-6 text-white sm:p-8">
      <p className="text-xs uppercase tracking-[.2em] text-orange-300">
        Your selected plan
      </p>
      <h2 className="mt-4 text-2xl font-semibold">{plan.product_name}</h2>
      <p className="mt-2 text-slate-300">{planName(plan)}</p>
      <p className="mt-6 text-3xl font-semibold">{money(plan)}</p>
      <p className="mt-2 text-sm text-slate-300">
        {plan.duration_days} days from checkout completion
      </p>
      {(expectedExpiry ?? plan.expected_expiry) && (
        <p className="mt-2 text-sm text-orange-200">
          Expected expiry: {date((expectedExpiry ?? plan.expected_expiry)!)}
        </p>
      )}
      <ul className="mt-7 space-y-3 text-sm">
        {plan.features.map((f) => (
          <li key={f} className="flex gap-2">
            <Check size={16} className="shrink-0 text-orange-300" />
            {f.replaceAll("_", " ").replaceAll(".", " · ")}
          </li>
        ))}
        {plan.limits.map((l) => (
          <li key={l.limit_code} className="flex gap-2">
            <Check size={16} className="shrink-0 text-orange-300" />
            {l.limit_code.replaceAll("_", " ")}:{" "}
            {l.limit_state === "limited" ? l.limit_value : l.limit_state}
          </li>
        ))}
      </ul>
      <p className="mt-8 border-t border-white/15 pt-5 text-xs leading-6 text-slate-300">
        Product access remains subject to availability and your account
        authorization.
      </p>
    </aside>
  );
}
export function PurchasePage() {
  const [contact, setContact] = useState({
    country: "NP",
    phoneCountry: "NP",
    phone: "",
  });
  const [plans, setPlans] = useState<Plan[]>(),
    [selected, setSelected] = useState<Plan>(),
    [order, setOrder] = useState<Order>(),
    [state, setState] = useState<AuthState>(),
    [message, setMessage] = useState("");
  const { busy, error, run } = useOperation();
  const requestKey = useRef("");
  const requestSignature = useRef("");
  const [details, setDetails] = useState<{
    [key: string]: string;
    name: string;
    email: string;
    billingAddress: string;
    businessId: string;
    terms: string;
  }>({
    name: "",
    email: "",
    billingAddress: "",
    businessId: "",
    terms: "",
  });
  const [businesses, setBusinesses] = useState<
    { business_id: string; name: string }[]
  >([]);
  const forward = (step: number) =>
    window.history.pushState(
      { blitzCheckout: true, step },
      "",
      window.location.href,
    );
  const back = useCallback(async () => {
    if (busy || order?.status === "paid") return;
    if (order) {
      await authRequest("/phase3/revise", { checkoutId: order.id });
      sessionStorage.removeItem("blitz-mock-checkout");
      setOrder(undefined);
      requestKey.current = "";
    } else setSelected(undefined);
    setMessage("");
  }, [busy, order]);
  useEffect(() => {
    const pop = () => {
      void run(back);
    };
    window.addEventListener("popstate", pop);
    return () => window.removeEventListener("popstate", pop);
  }, [back, run]);
  useEffect(() => {
    void run(async () => {
      const catalog = await authRequest<{ plans: Plan[] }>("/phase3/plans");
      setPlans(catalog.plans);
      const requested = new URLSearchParams(window.location.search).get(
        "product",
      );
      if (requested) {
        const match = catalog.plans.find((p) => p.product_code === requested);
        if (!match) throw Error("Plans for this product are not available.");
        setSelected(match);
      }
      const auth = await authRequest<AuthState>("/auth/session");
      setState(auth);
      if (auth.stage === "active" && auth.context?.role === "main_owner") {
        const owned = await authRequest<{
          items: { business_id: string; name: string }[];
        }>("/phase3/businesses");
        setBusinesses(owned.items);
        setDetails((d) => ({
          ...d,
          email: d.email || auth.context!.contactEmail,
          businessId:
            d.businessId || String(auth.context!.membership?.business_id ?? ""),
        }));
      }
      const previous = sessionStorage.getItem("blitz-mock-checkout");
      if (previous)
        try {
          const o = await authRequest<Order>("/phase3/order", {
            checkoutId: previous,
          });
          if (requested && o.snapshot.product_code !== requested) {
            sessionStorage.removeItem("blitz-mock-checkout");
            return;
          }
          setOrder(o);
          setSelected(o.snapshot);
        } catch {
          sessionStorage.removeItem("blitz-mock-checkout");
        }
    });
  }, [run]);
  useEffect(() => {
    if (
      order?.status !== "paid" ||
      (order.communications?.length
        ? order.communications
        : [order.delivery]
      ).every((mail) =>
        [
          "smtp_accepted",
          "local_capture",
          "permanently_failed",
          "delivery_recorded",
        ].includes(mail?.state ?? ""),
      )
    )
      return;
    const timer = setInterval(() => {
      void authRequest<Order>("/phase3/order", { checkoutId: order.id })
        .then(setOrder)
        .catch(() => {});
    }, 3000);
    return () => clearInterval(timer);
  }, [order]);
  const step = order ? (order.status === "paid" ? 3 : 2) : selected ? 1 : 0;
  async function checkout(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const fields = Object.fromEntries(new FormData(event.currentTarget));
    void run(async () => {
      const signature = JSON.stringify({
        fields,
        contact,
        planId: selected?.id,
      });
      if (requestSignature.current !== signature) {
        requestSignature.current = signature;
        requestKey.current = "";
      }
      requestKey.current ||= crypto.randomUUID();
      const result = await authRequest<Order>("/phase3/checkout", {
        planId: String(selected!.id),
        productCode: selected!.product_code,
        requestKey: requestKey.current,
        name: fields["name"],
        email: fields["email"],
        phone: internationalPhone(contact.phone, contact.phoneCountry),
        phoneCountry: contact.phoneCountry,
        billingAddress: fields["billingAddress"],
        country: contact.country,
        terms: fields["terms"] === "on",
        ...(fields["businessId"]
          ? { businessId: String(fields["businessId"]) }
          : {}),
      });
      sessionStorage.setItem("blitz-mock-checkout", result.id);
      setOrder(result);
      setSelected(result.snapshot);
      forward(2);
    });
  }
  async function payment(outcome: string) {
    void run(async () => {
      const result = await authRequest<Order>("/phase3/payment", {
        checkoutId: order!.id,
        outcome,
        requestKey: crypto.randomUUID(),
      });
      setOrder(result);
      setMessage(
        result.status === "paid"
          ? "Test checkout complete."
          : `Checkout ${result.status}. You can retry this checkout.`,
      );
    });
  }
  return (
    <main
      id="main"
      className="mx-auto w-full max-w-6xl px-4 pb-20 pt-28 sm:px-8 sm:pt-36"
    >
      <Progress step={step} />
      <div className="mb-8">
        <p className="text-xs font-semibold uppercase tracking-[.22em] text-orange-700">
          Start with Blitz
        </p>
        <h1 className="mt-3 font-display text-3xl font-semibold tracking-tight text-[#101b33] sm:text-5xl">
          {
            [
              "Choose your starting point",
              "A few details. One secure account.",
              "Review and complete your order",
              "Your next chapter starts here.",
            ][step]
          }
        </h1>
      </div>
      <Notice />
      {error && (
        <p
          role="alert"
          className="my-5 rounded-xl border border-red-200 bg-red-50 p-4 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {!plans && !error && (
        <p role="status" className="py-10">
          Loading available plans…
        </p>
      )}
      {message && (
        <p role="status" className="my-5 rounded-xl bg-slate-100 p-4 text-sm">
          {message}
        </p>
      )}
      {plans && !selected && (
        <div className="mt-8 grid gap-5 md:grid-cols-2">
          {!plans.length && <p>No plans are currently available.</p>}
          {plans.map((p) => (
            <article
              key={p.id}
              className="flex min-w-0 flex-col rounded-2xl border border-slate-200 bg-white p-6 shadow-sm sm:p-8"
            >
              <span className="text-xs font-medium uppercase tracking-widest text-orange-700">
                {p.product_name}
              </span>
              <h2 className="mt-4 text-2xl font-semibold text-[#101b33]">
                {p.product_name}
              </h2>
              <p className="mt-2 text-slate-600">{p.duration_days} days</p>
              <p className="my-6 text-3xl font-semibold">{money(p)}</p>
              <p className="mb-6 text-sm leading-6 text-slate-500">
                Set up your account and business with one secure checkout.
              </p>
              <Button
                className="mt-auto w-full bg-orange-600 hover:bg-orange-700"
                onClick={() => {
                  setSelected(p);
                  forward(1);
                }}
              >
                Choose {p.product_name}
                <ArrowRight size={16} />
              </Button>
            </article>
          ))}
        </div>
      )}
      {selected && (
        <div className="mt-8 grid items-start gap-6 lg:grid-cols-[1fr_360px]">
          <section className="min-w-0 rounded-2xl border border-slate-200 bg-white p-5 sm:p-8">
            {!order ? (
              <form onSubmit={checkout} className="space-y-5">
                <h2 className="text-xl font-semibold">
                  Personal & billing details
                </h2>
                <p className="text-sm leading-6 text-slate-500">
                  Use your personal email for sign-in. You will add a separate
                  business contact email during setup.
                </p>
                {[
                  ["name", "Full name", "text"],
                  ["email", "Personal email", "email"],
                  ["billingAddress", "Billing address", "text"],
                ].map(([name, label, type]) => (
                  <div key={name}>
                    <Label htmlFor={name}>{label}</Label>
                    <Input
                      id={name}
                      name={name}
                      type={type}
                      required
                      maxLength={
                        name === "billingAddress"
                          ? 500
                          : name === "email"
                            ? 254
                            : name === "name"
                              ? 120
                              : 80
                      }
                      autoComplete={
                        name === "email"
                          ? "email"
                          : name === "name"
                            ? "name"
                            : name === "phone"
                              ? "tel"
                              : "off"
                      }
                      className={fieldClass}
                      value={details[name!] ?? ""}
                      onChange={(e) =>
                        setDetails((d) => ({ ...d, [name!]: e.target.value }))
                      }
                    />
                  </div>
                ))}
                <CountryPhone {...contact} onChange={setContact} />
                {businesses.length > 0 && (
                  <label className="block text-sm">
                    Business for this purchase
                    <select
                      name="businessId"
                      required
                      className="mt-2 min-h-11 w-full rounded-lg border p-3"
                      value={details.businessId}
                      onChange={(e) =>
                        setDetails((d) => ({
                          ...d,
                          businessId: e.target.value,
                        }))
                      }
                    >
                      <option value="">Select your business</option>
                      {businesses.map((b) => (
                        <option key={b.business_id} value={b.business_id}>
                          {b.name}
                        </option>
                      ))}
                    </select>
                  </label>
                )}
                <label className="flex items-start gap-3 text-sm leading-6">
                  <input
                    name="terms"
                    type="checkbox"
                    checked={details.terms === "on"}
                    onChange={(e) =>
                      setDetails((d) => ({
                        ...d,
                        terms: e.target.checked ? "on" : "",
                      }))
                    }
                    required
                    className="mt-1.5"
                  />
                  <span>
                    I accept the checkout terms and privacy notice, and consent
                    to registration and account setup communications.
                  </span>
                </label>
                <details className="text-xs leading-6 text-slate-600">
                  <summary className="cursor-pointer font-medium">
                    Terms & privacy notice
                  </summary>
                  <p className="mt-2">
                    Contact and business details are used for registration,
                    verification, account security and business setup. They are
                    visible only to the account owner and authorized
                    administrators. Unfinished product access is excluded.
                  </p>
                </details>
                <Button
                  type="submit"
                  disabled={busy}
                  className="w-full bg-orange-600 hover:bg-orange-700"
                >
                  {busy ? "Creating checkout…" : "Continue to payment"}
                  <ArrowRight size={16} />
                </Button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void run(back)}
                  className="w-full text-sm text-slate-600"
                >
                  Back to plans
                </button>
              </form>
            ) : order.status === "paid" ? (
              <div className="space-y-5">
                <span className="inline-flex rounded-full bg-green-50 p-3 text-green-700">
                  <Check />
                </span>
                <h2 className="text-2xl font-semibold">
                  Your order is complete
                </h2>
                <p className="text-sm leading-7 text-slate-600">
                  {state?.stage === "active"
                    ? "Your purchase is recorded. Your existing password, MFA and business setup are unchanged."
                    : "Your original purchase is recorded. Use the verification link and temporary password in your account setup email to continue activation."}
                </p>
                <ul
                  className="space-y-3 text-sm leading-7 text-slate-600"
                  aria-label="Email delivery status"
                >
                  {(order.communications?.length
                    ? order.communications
                    : [
                        {
                          kind: order.emailKind ?? "registration",
                          ...order.delivery,
                        },
                      ]
                  ).map((mail) => (
                    <li key={mail.kind}>
                      {deliveryMessage(
                        mail.kind,
                        mail.state
                          ? (mail as NonNullable<Order["delivery"]>)
                          : null,
                      )}
                    </li>
                  ))}
                </ul>
                <p className="break-all rounded-xl bg-slate-50 p-4 text-sm">
                  Purchase reference: {order.id}
                  <span className="mt-2 block">
                    Customer email: {order.email}
                  </span>
                </p>
                <a
                  href="/login"
                  className="inline-flex rounded-lg bg-orange-600 px-5 py-3 text-sm font-semibold text-white"
                >
                  Go to Login <ArrowRight className="ml-2" size={16} />
                </a>
                <p>
                  <a
                    className="text-sm text-orange-800 underline"
                    href="/request-password"
                  >
                    Request Password
                  </a>
                </p>
                <Button
                  type="button"
                  variant="outline"
                  disabled={busy}
                  onClick={() =>
                    void run(async () => {
                      const result = await authRequest<{ message: string }>(
                        "/phase3/resend",
                        { checkoutId: order.id },
                      );
                      setMessage(result.message);
                      setOrder(
                        await authRequest<Order>("/phase3/order", {
                          checkoutId: order.id,
                        }),
                      );
                    })
                  }
                >
                  Request delivery again
                </Button>
              </div>
            ) : (
              <div className="space-y-5">
                <CreditCard className="text-orange-600" />
                <h2 className="text-2xl font-semibold">
                  Complete your checkout
                </h2>
                <p className="text-sm leading-7 text-slate-600">
                  Complete this test transaction to record your order and
                  continue account setup. Payment credentials are not required.
                </p>
                <p className="text-sm">
                  Current status: <strong>{order.status}</strong>
                </p>
                <button
                  type="button"
                  className="text-sm text-orange-800 underline"
                  disabled={busy}
                  onClick={() => void run(back)}
                >
                  Back to details
                </button>
                <p className="break-all text-xs text-slate-500">
                  Reference: {order.id}
                </p>
                <Button
                  className="w-full bg-orange-600 hover:bg-orange-700"
                  disabled={busy}
                  onClick={() => void payment("success")}
                >
                  {busy
                    ? "Processing your order…"
                    : "Complete checkout — no charge"}
                </Button>
              </div>
            )}
          </section>
          <Summary plan={selected} expectedExpiry={order?.expectedExpiry} />
        </div>
      )}
    </main>
  );
}
export function VerificationPage() {
  const token = useRef("");
  const [done, setDone] = useState(false);
  const { busy, error, run } = useOperation();
  useEffect(() => {
    token.current =
      new URLSearchParams(window.location.hash.slice(1)).get("token") ?? "";
    window.history.replaceState(null, "", window.location.pathname);
  }, []);
  return (
    <div className="space-y-6">
      <p className="text-xs uppercase tracking-widest text-orange-700">
        Your secure first step
      </p>
      <h1 className="font-display text-3xl font-semibold">
        {done ? "Email verified" : "Verify your personal email"}
      </h1>
      <p className="text-sm leading-7 text-slate-600">
        {done
          ? "Your email is confirmed. Sign in with the Temporary Password from your registration email to continue. Verification alone does not sign you in."
          : "Confirm the email used for your purchase. This link expires after 30 minutes and works once."}
      </p>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      {done ? (
        <a
          href="/login"
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex rounded-lg bg-orange-600 px-5 py-3 font-medium text-white"
        >
          Open sign-in in a new tab <ArrowRight className="ml-2" size={18} />
        </a>
      ) : (
        <Button
          disabled={busy}
          onClick={() =>
            void run(async () => {
              await authRequest("/onboarding/verify", { token: token.current });
              token.current = "";
              setDone(true);
            })
          }
        >
          {busy ? "Verifying…" : "Verify email"}
        </Button>
      )}
      <p>
        <a
          href="/purchase/continue"
          className="text-sm text-orange-800 underline"
        >
          Expired link? Request new instructions
        </a>
      </p>
    </div>
  );
}
export function ContinuationPage() {
  const [message, setMessage] = useState("");
  const { busy, error, run } = useOperation();
  return (
    <div className="space-y-6">
      <RefreshCw className="text-orange-600" />
      <h1 className="font-display text-3xl font-semibold">Request Password</h1>
      <p className="text-sm leading-7 text-slate-600">
        Use your original personal purchase email. An expired Temporary Password
        does not cancel your subscription or require another payment.
      </p>
      <form
        className="space-y-5"
        onSubmit={(event) => {
          event.preventDefault();
          const email = new FormData(event.currentTarget).get("email");
          void run(async () =>
            setMessage(
              (
                await authRequest<{ message: string }>("/onboarding/reissue", {
                  email,
                })
              ).message,
            ),
          );
        }}
      >
        <div>
          <Label htmlFor="continuation-email">Personal purchase email</Label>
          <Input
            id="continuation-email"
            name="email"
            type="email"
            required
            autoComplete="email"
            className={fieldClass}
          />
        </div>
        <Button type="submit" disabled={busy} className="w-full">
          {busy ? "Requesting…" : "Request Password"}
        </Button>
      </form>
      {error && (
        <p role="alert" className="text-sm text-red-800">
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-green-800">
          {message}
        </p>
      )}
      <a className="text-sm text-orange-800 underline" href="/login">
        Back to Login
      </a>
    </div>
  );
}
export function OnboardingPage() {
  const [setup, setSetup] = useState<Setup>(),
    [auth, setAuth] = useState<AuthState>(),
    [draft, setDraft] = useState<Draft>({
      name: "",
      industry: "",
      address: "",
      businessEmail: "",
      businessPhone: "",
      country: "NP",
      phoneCountry: "NP",
    }),
    [message, setMessage] = useState("");
  const { busy, error, run } = useOperation();
  const load = useCallback(async () => {
    const state = await authRequest<AuthState>("/auth/session");
    setAuth(state);
    if (state.stage === "anonymous") {
      window.location.replace("/login");
      return;
    }
    const result = await authRequest<Setup>("/onboarding/onboarding");
    if (result.businessId) {
      window.location.replace("/business");
      return;
    }
    setSetup(result);
    setDraft((d) => ({ ...d, ...result.draft }));
  }, []);
  useEffect(() => {
    void run(load);
  }, [load, run]);
  const change = (name: keyof Draft, value: string) =>
    setDraft((d) => ({ ...d, [name]: value }));
  const checkedDraft = () => ({
    ...draft,
    businessPhone: internationalPhone(
      draft.businessPhone,
      draft.phoneCountry ?? "NP",
    ),
  });
  const permitted = setup && ["setup", "security"].includes(setup.state);
  return (
    <div className="space-y-6">
      <p className="text-xs font-semibold uppercase tracking-[.18em] text-orange-700">
        Business setup
      </p>
      <h1 className="font-display text-3xl font-semibold text-[#101b33]">
        Make space for your business.
      </h1>
      {error && (
        <p
          role="alert"
          className="rounded-lg bg-red-50 p-3 text-sm text-red-900"
        >
          {error}
        </p>
      )}
      {message && (
        <p role="status" className="text-sm text-green-800">
          {message}
        </p>
      )}
      {!setup && !error && <p role="status">Loading your saved setup…</p>}
      {setup && (
        <>
          <p className="break-words text-sm leading-6 text-slate-600">
            Personal sign-in email: <strong>{setup.personalEmail}</strong>
            <br />
            Access valid{" "}
            {setup.expiresAt
              ? "until " + date(setup.expiresAt)
              : "until revoked"}
            . Your draft is saved separately from your password.
          </p>
          {!permitted ? (
            <section className="rounded-xl border border-amber-200 p-5">
              <h2 className="font-semibold">
                Setup is {setup.state.replaceAll("_", " ")}
              </h2>
              <p className="mt-2 text-sm">
                A valid, unsuspended subscription is required to create a
                workspace. Contact support if you need help.
              </p>
            </section>
          ) : (
            <>
              <ol
                aria-label="Setup progress"
                className="grid grid-cols-3 gap-3 text-xs"
              >
                <li className="rounded-lg bg-orange-50 p-3">
                  1. Permanent password
                </li>
                <li
                  className={`rounded-lg p-3 ${setup.passwordSet ? "bg-green-50" : "bg-slate-100"}`}
                >
                  2. Authenticator
                </li>
                <li
                  className={`rounded-lg p-3 ${auth?.stage === "active" ? "bg-green-50" : "bg-slate-100"}`}
                >
                  3. Business details
                </li>
              </ol>
              {setup.passwordSet && auth?.stage === "active" && (
                <>
                  <form
                    className="space-y-5"
                    onSubmit={(event) => {
                      event.preventDefault();
                      void run(async () => {
                        await authRequest("/onboarding/draft", checkedDraft());
                        setMessage(
                          "Your business details are saved. You can return while your authorized access remains valid.",
                        );
                      });
                    }}
                  >
                    <div>
                      <SearchChoice
                        label="Business type"
                        value={draft.industry}
                        onChange={(value) => change("industry", value)}
                        options={businessIndustries.map(([value, label]) => ({
                          value,
                          label: businessNiches.find((n) => n.id === value)
                            ? `${businessNiches.find((n) => n.id === value)!.parent} · ${label}`
                            : label,
                        }))}
                      />
                      {draft.industry === "other" && (
                        <div className="mt-4">
                          <Label htmlFor="custom-industry">
                            Describe your business type
                          </Label>
                          <Input
                            id="custom-industry"
                            value={draft.customIndustry ?? ""}
                            onChange={(event) =>
                              change("customIndustry", event.target.value)
                            }
                            maxLength={80}
                            required
                          />
                        </div>
                      )}
                    </div>
                    {(
                      [
                        ["name", "Business name", "text"],
                        ["address", "Business address", "text"],
                        ["businessEmail", "Business contact email", "email"],
                      ] as const
                    ).map(([name, label, type]) => (
                      <div key={name}>
                        <Label htmlFor={"business-" + name}>{label}</Label>
                        <Input
                          id={"business-" + name}
                          type={type}
                          value={draft[name]}
                          onChange={(event) => change(name, event.target.value)}
                          required
                          maxLength={
                            name === "address"
                              ? 500
                              : name === "businessEmail"
                                ? 254
                                : 120
                          }
                          className={fieldClass}
                        />
                      </div>
                    ))}
                    <CountryPhone
                      country={draft.country ?? "NP"}
                      phoneCountry={draft.phoneCountry ?? "NP"}
                      phone={draft.businessPhone}
                      phoneLabel="Business Phone"
                      onChange={(values) =>
                        setDraft((d) => ({
                          ...d,
                          country: values.country,
                          phoneCountry: values.phoneCountry,
                          businessPhone: values.phone,
                        }))
                      }
                    />
                    <Button
                      type="submit"
                      variant="outline"
                      disabled={busy}
                      className="w-full"
                    >
                      Save business details
                    </Button>
                  </form>
                  <div className="space-y-3 rounded-xl border bg-white p-4">
                    <Label htmlFor="business-logo">
                      Business logo (optional)
                    </Label>
                    <p className="text-xs leading-5 text-slate-500">
                      PNG only. Up to 512 KB and 1024 × 1024 pixels. Stored
                      privately for your business.
                    </p>
                    {setup.logo && (
                      <img
                        src={setup.logo}
                        alt="Your business logo preview"
                        className="h-20 w-20 rounded-lg border object-contain"
                      />
                    )}
                    <Input
                      id="business-logo"
                      type="file"
                      accept="image/png"
                      disabled={busy}
                      onChange={(event) => {
                        const file = event.target.files?.[0];
                        if (!file) return;
                        void run(async () => {
                          if (file.size > 524288)
                            throw Error("Choose a PNG smaller than 512 KB.");
                          const image = await new Promise<string>(
                            (resolve, reject) => {
                              const reader = new FileReader();
                              reader.onload = () =>
                                resolve(String(reader.result));
                              reader.onerror = () =>
                                reject(Error("Unable to read the logo."));
                              reader.readAsDataURL(file);
                            },
                          );
                          const result = await authRequest<{ logo: string }>(
                            "/onboarding/logo",
                            { image },
                          );
                          setSetup((s) =>
                            s ? { ...s, logo: result.logo } : s,
                          );
                          setMessage("Business logo saved.");
                        });
                      }}
                    />
                  </div>
                </>
              )}
              {!setup.passwordSet ? (
                <form
                  className="space-y-5 rounded-xl border bg-white p-4"
                  onSubmit={(event) => {
                    event.preventDefault();
                    const data = Object.fromEntries(
                      new FormData(event.currentTarget),
                    );
                    void run(async () => {
                      await authRequest("/onboarding/password", data);
                      window.location.assign("/security/verify");
                    });
                  }}
                >
                  <div>
                    <h2 className="flex items-center gap-2 font-semibold">
                      <LockKeyhole size={18} />
                      Set your permanent password
                    </h2>
                    <p className="mt-2 text-xs leading-6 text-slate-500">
                      At least 12 characters, including uppercase, lowercase, a
                      number and a symbol. Each field has its own visibility
                      control.
                    </p>
                  </div>
                  <div>
                    <Label htmlFor="permanent-password">
                      Permanent password
                    </Label>
                    <PasswordInput
                      id="permanent-password"
                      name="password"
                      autoComplete="new-password"
                      required
                      minLength={12}
                      pattern="(?=.*[a-z])(?=.*[A-Z])(?=.*[0-9])(?=.*[\p{P}\p{S}]).{12,}"
                    />
                  </div>
                  <div>
                    <Label htmlFor="permanent-confirmation">
                      Confirm permanent password
                    </Label>
                    <PasswordInput
                      id="permanent-confirmation"
                      name="passwordConfirmation"
                      autoComplete="new-password"
                      required
                      minLength={12}
                    />
                  </div>
                  <Button
                    type="submit"
                    disabled={busy}
                    className="w-full bg-orange-600 hover:bg-orange-700"
                  >
                    Save password & continue
                  </Button>
                </form>
              ) : auth?.stage !== "active" ? (
                <a
                  href="/security/verify"
                  className="block rounded-lg bg-orange-600 px-4 py-3 text-center text-sm font-semibold text-white"
                >
                  Complete two-factor authentication
                </a>
              ) : (
                <Button
                  disabled={busy}
                  className="w-full bg-orange-600 hover:bg-orange-700"
                  onClick={() =>
                    void run(async () => {
                      await authRequest("/onboarding/draft", checkedDraft());
                      const result = await authRequest<{ destination: string }>(
                        "/onboarding/complete",
                        {},
                      );
                      window.location.assign(result.destination);
                    })
                  }
                >
                  Create business workspace
                  <ArrowRight size={17} />
                </Button>
              )}
            </>
          )}
        </>
      )}
    </div>
  );
}
export function BusinessOverview() {
  const [data, setData] = useState<Dashboard>();
  const { error, run } = useOperation();
  useEffect(() => {
    void run(async () =>
      setData(await authRequest<Dashboard>("/phase3/dashboard")),
    );
  }, [run]);
  return (
    <div className="min-h-dvh bg-[#faf9f6]">
      <header className="border-b bg-white">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-3 px-4 py-4 sm:px-8">
          <HeaderBrand />
          <div className="flex items-center gap-4 text-sm">
            <a href="/account/security" className="text-slate-700">
              Profile & security
            </a>
            <Button
              variant="outline"
              onClick={() =>
                void run(async () => {
                  await authRequest("/auth/logout", {});
                  window.location.assign("/login");
                })
              }
            >
              Sign out
            </Button>
          </div>
        </div>
      </header>
      <main id="main" className="mx-auto max-w-6xl px-4 py-8 sm:px-8 sm:py-12">
        {error && (
          <p
            role="alert"
            className="mt-6 rounded-xl bg-red-50 p-4 text-red-900"
          >
            {error}
          </p>
        )}
        {!data && !error && (
          <p role="status" className="py-8">
            Loading your business overview…
          </p>
        )}
        {data && (
          <>
            <section className="my-8 flex flex-wrap items-center gap-5">
              <div className="grid h-20 w-20 place-items-center overflow-hidden rounded-2xl border bg-white">
                {data.logo ? (
                  <img
                    src={data.logo}
                    alt="Business logo"
                    className="h-full w-full object-contain"
                  />
                ) : (
                  <Building2 className="text-orange-600" size={32} />
                )}
              </div>
              <div className="min-w-0">
                <p className="text-xs font-semibold uppercase tracking-widest text-orange-700">
                  Main Business Owner · setup complete
                </p>
                <h1 className="mt-2 break-words font-display text-3xl font-semibold text-[#101b33] sm:text-4xl">
                  {data.business.name}
                </h1>
                <p className="mt-2 text-sm text-slate-500">
                  {data.business.business_type}
                </p>
              </div>
            </section>
            <div className="grid gap-5 lg:grid-cols-[1.5fr_1fr]">
              <section className="min-w-0 space-y-5 rounded-2xl border bg-white p-5 sm:p-7">
                <h2 className="text-xl font-semibold">Your subscriptions</h2>
                {data.purchases.map((p) => {
                  const plan = JSON.parse(p.snapshot) as Plan;
                  return (
                    <article
                      key={p.id}
                      className="rounded-xl border border-slate-200 p-4"
                    >
                      <div className="flex flex-wrap justify-between gap-3">
                        <h3 className="font-semibold">{plan.product_name}</h3>
                        <span className="rounded-full bg-amber-50 px-3 py-1 text-xs text-amber-900">
                          Development ·{" "}
                          {Date.parse(p.expires_at + "Z") <= Date.now()
                            ? "expired"
                            : p.subscription_status}
                        </span>
                      </div>
                      <p className="mt-2 text-sm text-slate-600">
                        {plan.plan_name} · {money(plan)} · {plan.duration_days}{" "}
                        days
                      </p>
                      <p className="mt-4 text-xs leading-6 text-slate-500">
                        Purchased {date(p.created_at)}
                        <br />
                        Valid until {date(p.expires_at)}
                      </p>
                    </article>
                  );
                })}
                <div className="rounded-xl bg-slate-50 p-5">
                  <h3 className="flex items-center gap-2 font-medium">
                    <LockKeyhole size={17} />
                    Product modules
                  </h3>
                  <p className="mt-2 text-sm leading-7 text-slate-500">
                    No operational modules have been released for this
                    development workspace. Your subscription does not enable
                    unfinished features.
                  </p>
                </div>
              </section>
              <div className="min-w-0 space-y-5">
                <section className="rounded-2xl border bg-white p-5 sm:p-7">
                  <h2 className="font-semibold">Owner & business</h2>
                  <dl className="mt-4 space-y-4 break-words text-sm">
                    {[
                      ["Main owner", data.name],
                      ["Personal sign-in email", data.personalEmail],
                      ["Business contact email", data.business.contact_email],
                      ["Business contact number", data.business.contact_phone],
                      ["Business address", data.business.address],
                    ].map(([label, value]) => (
                      <div key={label}>
                        <dt className="text-xs text-slate-500">{label}</dt>
                        <dd className="mt-1">{value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
                <section className="rounded-2xl border bg-white p-5 sm:p-7">
                  <h2 className="font-semibold">Recent activity</h2>
                  {data.activities.length ? (
                    <ul className="mt-4 space-y-3 text-sm">
                      {data.activities.map((a, i) => (
                        <li
                          key={i}
                          className="border-l-2 border-orange-200 pl-3"
                        >
                          <p>{a.event.replaceAll("_", " ")}</p>
                          <time className="text-xs text-slate-500">
                            {date(a.created_at)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-sm text-slate-500">
                      No recent activity.
                    </p>
                  )}
                </section>
                <section className="rounded-2xl border bg-white p-5 sm:p-7">
                  <h2 className="font-semibold">Notifications</h2>
                  <p className="mt-3 text-sm leading-6 text-slate-500">
                    Registration email:{" "}
                    {data.registrationDelivery?.transport === "spool" &&
                    data.registrationDelivery.status === "delivered"
                      ? "ready in private local inbox"
                      : data.registrationDelivery?.transport === "smtp" &&
                          data.registrationDelivery.accepted_at
                        ? "accepted by SMTP; inbox receipt is not confirmed"
                        : data.registrationDelivery?.status === "delivered"
                          ? "processing recorded; external delivery is unconfirmed"
                          : (data.registrationDelivery?.status ??
                            "not recorded")}
                    . Business setup is complete.
                  </p>
                  {data.securityEvents.length > 0 ? (
                    <ul className="mt-3 space-y-3 text-sm">
                      {data.securityEvents.map((event, index) => (
                        <li
                          key={index}
                          className="border-l-2 border-orange-100 pl-3"
                        >
                          <span>{event.event.replaceAll("_", " ")}</span>
                          <time className="block text-xs text-slate-500">
                            {date(event.created_at)}
                          </time>
                        </li>
                      ))}
                    </ul>
                  ) : (
                    <p className="mt-3 text-xs text-slate-500">
                      No recent account notifications.
                    </p>
                  )}
                </section>
              </div>
            </div>
          </>
        )}
      </main>
    </div>
  );
}
