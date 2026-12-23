import {
  useCallback,
  useEffect,
  useRef,
  useState,
  type FormEvent,
} from "react";
import { authRequest } from "@/lib/central-auth";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { CountryPhone, SearchChoice } from "./InternationalFields";
import { workspaceTemplate } from "@/lib/workspace-templates";
type Meta = {
  name: string;
  industry: string;
  email: string;
  phone: string;
  country: string;
  phoneCountry: string;
  address: string;
  image?: string;
};
type Workspace = {
  business_id: string;
  name: string;
  industry_key: string;
  status: string;
  revision: number;
  metadata: Meta;
};
type Product = { code: string; name: string; lifecycle: string };
type TestingData = {
  workspaces: Workspace[];
  selection?: { business_id: string };
  products: Product[];
  industries: [string, string][];
  activity: { action: string; created_at: string }[];
};
const blank: Meta = {
  name: "",
  industry: "travel",
  email: "",
  phone: "",
  country: "NP",
  phoneCountry: "NP",
  address: "",
};
function useTask() {
  const guard = useRef(false),
    [busy, setBusy] = useState(false),
    [message, setMessage] = useState("");
  const run = async (fn: () => Promise<void>) => {
    if (guard.current) return;
    guard.current = true;
    setBusy(true);
    setMessage("");
    try {
      await fn();
    } catch (e) {
      setMessage(e instanceof Error ? e.message : "Please retry.");
    } finally {
      guard.current = false;
      setBusy(false);
    }
  };
  return { busy, message, setMessage, run };
}
function Assurance() {
  return (
    <p className="rounded-xl border border-orange-200 bg-orange-50 p-4 text-sm">
      Changes require recent password and authenticator verification.{" "}
      <a href="/account/security" className="font-semibold underline">
        Reauthenticate in Account Security
      </a>
    </p>
  );
}
export function AdminTestingPanel() {
  const [data, setData] = useState<TestingData>(),
    [meta, setMeta] = useState<Meta>(blank),
    [editing, setEditing] = useState<Workspace>(),
    [form, setForm] = useState(false),
    [confirmation, setConfirmation] = useState("");
  const { busy, message, setMessage, run } = useTask(),
    request = useRef({ body: "", key: "" });
  const load = useCallback(
    async () =>
      setData(await authRequest<TestingData>("/administration/testing")),
    [],
  );
  useEffect(() => {
    load().catch((e) => setMessage(e.message));
  }, [load, setMessage]);
  const selected = data?.workspaces.find(
    (w) =>
      String(w.business_id) === String(data.selection?.business_id) &&
      w.status === "active",
  );
  async function action(w: Workspace, action: string) {
    void run(async () => {
      const result = await authRequest<{ message: string }>(
        "/administration/testing",
        {
          action,
          businessId: String(w.business_id),
          ...(action === "select" ? {} : { revision: Number(w.revision) }),
          ...(action === "reset" ? { confirmName: confirmation } : {}),
        },
      );
      await load();
      setMessage(result.message);
      setConfirmation("");
    });
  }
  async function save(e: FormEvent) {
    e.preventDefault();
    void run(async () => {
      const payload = {
        metadata: meta,
        ...(editing
          ? {
              action: "edit",
              businessId: String(editing.business_id),
              revision: Number(editing.revision),
            }
          : { action: "create" }),
      };
      const body = JSON.stringify(payload);
      if (request.current.body !== body)
        request.current = { body, key: crypto.randomUUID() };
      await authRequest("/administration/testing", {
        ...payload,
        ...(!editing ? { requestKey: request.current.key } : {}),
      });
      setForm(false);
      setEditing(undefined);
      setMeta(blank);
      await load();
      setMessage(
        "Testing business saved. No customer or financial records were created.",
      );
    });
  }
  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <p className="text-xs font-semibold uppercase tracking-widest text-orange-700">
            Internal testing · isolated records
          </p>
          <h2 className="mt-2 text-2xl font-semibold">Product Testing</h2>
        </div>
        <Button
          disabled={busy}
          onClick={() => {
            setEditing(undefined);
            setMeta(blank);
            setForm(true);
          }}
        >
          Add Test Business
        </Button>
      </div>
      <Assurance />
      {message && (
        <p role="status" className="rounded-xl border bg-white p-4 text-sm">
          {message}
        </p>
      )}
      {form && (
        <form
          onSubmit={save}
          className="space-y-4 rounded-2xl border bg-white p-5"
        >
          <h3 className="text-lg font-semibold">
            {editing ? "Edit testing business" : "Add Test Business"}
          </h3>
          {[
            ["name", "Business name"],
            ["email", "Business email (optional)"],
            ["address", "Address (optional)"],
          ].map(([key, label]) => (
            <label key={key} className="block text-sm">
              {label}
              <Input
                name={key}
                required={key === "name"}
                type={key === "email" ? "email" : "text"}
                value={String(meta[key as keyof Meta] ?? "")}
                onChange={(e) =>
                  setMeta((m) => ({ ...m, [key!]: e.target.value }))
                }
                maxLength={key === "address" ? 500 : 120}
              />
            </label>
          ))}
          <SearchChoice
            label="Business type"
            value={meta.industry}
            onChange={(industry) => setMeta((m) => ({ ...m, industry }))}
            options={(data?.industries ?? []).map(([value, label]) => ({
              value,
              label,
            }))}
          />
          <CountryPhone
            required={false}
            {...meta}
            onChange={(phone) => setMeta((m) => ({ ...m, ...phone }))}
          />
          <label className="block text-sm">
            Business logo (PNG, maximum 512 KB)
            <Input
              type="file"
              accept="image/png"
              onChange={(e) => {
                const file = e.target.files?.[0];
                if (!file) return;
                if (file.size > 524288) {
                  setMessage("Choose a PNG of at most 512 KB.");
                  return;
                }
                const reader = new FileReader();
                reader.onload = () =>
                  setMeta((m) => ({ ...m, image: String(reader.result) }));
                reader.readAsDataURL(file);
              }}
            />
          </label>
          {meta.image && (
            <img
              src={meta.image}
              alt="Testing business logo preview"
              className="h-16 w-16 object-contain"
            />
          )}
          <div className="flex gap-3">
            <Button disabled={busy}>
              {busy ? "Saving…" : "Save testing business"}
            </Button>
            <Button
              type="button"
              variant="outline"
              disabled={busy}
              onClick={() => setForm(false)}
            >
              Cancel
            </Button>
          </div>
        </form>
      )}
      <div className="grid gap-4 lg:grid-cols-2">
        <section className="rounded-2xl border bg-white p-5">
          <h3 className="font-semibold">Testing businesses</h3>
          {data?.workspaces.length === 0 && (
            <p className="mt-4 text-sm text-slate-500">
              Create an isolated testing business to begin.
            </p>
          )}
          <div className="mt-4 space-y-3">
            {data?.workspaces.map((w) => (
              <article key={w.business_id} className="rounded-xl border p-4">
                <h4 className="font-semibold">{w.name}</h4>
                <p className="mt-1 text-sm text-slate-500">
                  {workspaceTemplate(w.industry_key).industry} · {w.status}
                </p>
                {w.status === "active" && (
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void action(w, "select")}
                    >
                      {String(selected?.business_id) === String(w.business_id)
                        ? "Current workspace"
                        : "Select workspace"}
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => {
                        setMeta(w.metadata);
                        setEditing(w);
                        setForm(true);
                      }}
                    >
                      Edit
                    </Button>
                    <Button
                      variant="outline"
                      disabled={busy}
                      onClick={() => void action(w, "archive")}
                    >
                      Archive
                    </Button>
                  </div>
                )}
              </article>
            ))}
          </div>
        </section>
        <section className="rounded-2xl border bg-white p-5">
          <h3 className="font-semibold">
            {selected
              ? workspaceTemplate(selected.industry_key).title
              : "Testing overview"}
          </h3>
          <p className="mt-3 text-sm text-slate-500">
            {selected?.name ?? "Select a testing business."} Internal access
            requires no purchase and produces no revenue. External integrations
            remain closed.
          </p>
          {selected && (
            <>
              <p className="mt-4 text-xs text-slate-500">
                Reset removes only this workspace's isolated test records. It
                preserves the business, other workspaces and customer records.
              </p>
              <label className="mt-4 block text-sm">
                Type {selected.name} to confirm reset
                <Input
                  value={confirmation}
                  onChange={(e) => setConfirmation(e.target.value)}
                />
              </label>
              <Button
                variant="outline"
                className="mt-3"
                disabled={busy || confirmation !== selected.name}
                onClick={() => void action(selected, "reset")}
              >
                Reset selected testing data
              </Button>
            </>
          )}
        </section>
      </div>
      <section>
        <h3 className="mb-4 text-lg font-semibold">
          Available products and development status
        </h3>
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
          {data?.products.map((p) => (
            <article key={p.code} className="rounded-2xl border bg-white p-5">
              <h4 className="font-semibold">{p.name}</h4>
              <p className="mt-3 text-sm">
                {p.lifecycle} ·{" "}
                {p.lifecycle === "available"
                  ? "Internal testing entitlement"
                  : "Awaiting availability"}
              </p>
              <p className="mt-3 text-sm text-slate-500">
                Product execution is not released. No subscription or payment is
                created.
              </p>
            </article>
          ))}
        </div>
      </section>
      <section className="rounded-2xl border bg-white p-5">
        <h3 className="font-semibold">Testing activity</h3>
        {data?.activity.length === 0 && (
          <p className="mt-3 text-sm text-slate-500">
            No testing activity yet.
          </p>
        )}
        {data?.activity.map((a, i) => (
          <p className="mt-3 text-sm" key={i}>
            {a.action.replaceAll("_", " ")} · {a.created_at}
          </p>
        ))}
      </section>
      <a
        href="/admin/products"
        className="text-sm font-semibold text-orange-700 underline"
      >
        Return to Products Administration
      </a>
    </div>
  );
}
type GrantsData = {
  items: {
    id: string;
    name: string;
    email: string;
    scope: string;
    status: string;
    expires_at: string | null;
    justification: string;
    business_name: string | null;
    delivery_status?: string;
    delivery_transport?: string;
    accepted_at?: string | null;
    products?: Product[];
  }[];
  products: Product[];
  industries: [string, string][];
};
export function ComplimentaryCustomers() {
  const [data, setData] = useState<GrantsData>(),
    [scope, setScope] = useState("selected"),
    [products, setProducts] = useState<string[]>([]),
    [contact, setContact] = useState({
      country: "NP",
      phoneCountry: "NP",
      phone: "",
    }),
    [industry, setIndustry] = useState(""),
    [expiry, setExpiry] = useState(false),
    [existing, setExisting] = useState(false),
    [statusTarget, setStatusTarget] = useState("");
  const { busy, message, setMessage, run } = useTask(),
    request = useRef({ body: "", key: "" });
  const load = useCallback(
    async () =>
      setData(await authRequest<GrantsData>("/administration/complimentary")),
    [],
  );
  useEffect(() => {
    load().catch((e) => setMessage(e.message));
  }, [load, setMessage]);
  function submit(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    const fields = Object.fromEntries(new FormData(e.currentTarget));
    void run(async () => {
      const payload = {
        name: String(fields["name"]),
        email: String(fields["email"]),
        businessName: String(fields["businessName"]),
        ...(industry ? { industry } : {}),
        ...contact,
        scope,
        products,
        expiresAt: expiry
          ? new Date(String(fields["expiresAt"])).toISOString()
          : null,
        justification: String(fields["justification"]),
        ...(existing
          ? { confirmExisting: true, businessId: String(fields["businessId"]) }
          : {}),
      };
      const body = JSON.stringify(payload);
      if (request.current.body !== body)
        request.current = { body, key: crypto.randomUUID() };
      const result = await authRequest<{ message: string }>(
        "/administration/complimentary",
        { ...payload, requestKey: request.current.key },
      );
      await load();
      setMessage(result.message);
    });
  }
  return (
    <div className="space-y-6">
      <div>
        <p className="text-xs font-semibold uppercase tracking-widest text-orange-700">
          Authorized business access
        </p>
        <h2 className="mt-2 text-2xl font-semibold">Add Customer</h2>
        <p className="mt-3 text-sm text-slate-500">
          Complimentary access is separate from paid subscriptions and internal
          testing. Existing passwords and MFA remain unchanged.
        </p>
      </div>
      <Assurance />
      {message && (
        <p role="status" className="rounded-xl border bg-white p-4 text-sm">
          {message}
        </p>
      )}
      <form
        onSubmit={submit}
        className="grid gap-5 rounded-2xl border bg-white p-5 md:grid-cols-2"
      >
        {[
          ["name", "Account holder full name"],
          ["email", "Registration email"],
          ["businessName", "Intended business name (optional)"],
        ].map(([key, label]) => (
          <label className="block text-sm" key={key}>
            {label}
            <Input
              name={key}
              required={key !== "businessName"}
              type={key === "email" ? "email" : "text"}
              maxLength={key === "email" ? 254 : 120}
            />
          </label>
        ))}
        <SearchChoice
          label="Business category (optional)"
          value={industry}
          onChange={setIndustry}
          options={(data?.industries ?? []).map(([value, label]) => ({
            value,
            label,
          }))}
        />
        <div className="md:col-span-2">
          <CountryPhone required={false} {...contact} onChange={setContact} />
        </div>
        <label className="block text-sm">
          Complimentary access scope
          <select
            aria-label="Complimentary access scope"
            value={scope}
            onChange={(e) => setScope(e.target.value)}
            className="mt-2 min-h-11 w-full rounded-lg border p-3"
          >
            <option value="selected">Selected products</option>
            <option value="current">All currently available products</option>
            <option value="future">
              All current and future available products
            </option>
          </select>
        </label>
        <label className="block text-sm">
          Access validity
          <select
            aria-label="Access validity"
            value={expiry ? "fixed" : "indefinite"}
            onChange={(e) => setExpiry(e.target.value === "fixed")}
            className="mt-2 min-h-11 w-full rounded-lg border p-3"
          >
            <option value="indefinite">Until manually revoked</option>
            <option value="fixed">Fixed expiration</option>
          </select>
        </label>
        {expiry && (
          <label className="block text-sm">
            Expiration
            <Input name="expiresAt" type="datetime-local" required />
          </label>
        )}
        {scope === "selected" && (
          <fieldset className="space-y-3 rounded-xl border p-4 md:col-span-2">
            <legend className="text-sm">Available products</legend>
            {data?.products.length === 0 && (
              <p className="text-sm text-slate-500">
                No technically available products are currently listed.
              </p>
            )}
            {data?.products.map((p) => (
              <label className="flex gap-3 text-sm" key={p.code}>
                <input
                  type="checkbox"
                  checked={products.includes(p.code)}
                  onChange={(e) =>
                    setProducts((values) =>
                      e.target.checked
                        ? [...values, p.code]
                        : values.filter((code) => code !== p.code),
                    )
                  }
                />
                {p.name}
              </label>
            ))}
          </fieldset>
        )}
        <label className="block text-sm md:col-span-2">
          Reason / authorization reference
          <textarea
            name="justification"
            required
            minLength={20}
            maxLength={1000}
            className="mt-2 min-h-24 w-full rounded-lg border p-3"
          />
        </label>
        <label className="flex gap-3 text-sm md:col-span-2">
          <input
            type="checkbox"
            checked={existing}
            onChange={(e) => setExisting(e.target.checked)}
          />
          Assign access to an existing active customer with verified authority
          over the selected business
        </label>
        {existing && (
          <label className="block text-sm">
            Confirmed existing owned business ID
            <Input name="businessId" pattern="[0-9]+" required />
          </label>
        )}
        <Button disabled={busy} className="md:col-span-2">
          {busy
            ? "Saving authorization…"
            : "Create Customer and Send Invitation"}
        </Button>
      </form>
      <section className="space-y-4">
        <h3 className="text-lg font-semibold">
          Complimentary access assignments
        </h3>
        {data?.items.map((g) => (
          <article key={g.id} className="rounded-2xl border bg-white p-5">
            <h4 className="font-semibold">
              {g.name} · {g.business_name ?? "Awaiting business setup"}
            </h4>
            <p className="mt-2 break-all text-sm">{g.email}</p>
            <p className="mt-2 text-sm">
              {g.scope === "selected"
                ? "Selected products"
                : g.scope === "current"
                  ? "All products available when granted"
                  : "All current and future available products"}{" "}
              · {g.status} · {g.expires_at ?? "Until revoked"}
            </p>
            <p className="mt-2 text-sm text-slate-500">{g.justification}</p>
            {g.scope !== "future" && (
              <p className="mt-2 text-sm">
                Products:{" "}
                {g.products?.map((p) => p.name).join(", ") ||
                  "No products in this availability snapshot"}
              </p>
            )}
            <p className="mt-2 text-sm text-slate-500">
              Email:{" "}
              {g.delivery_status === "delivered"
                ? g.delivery_transport === "spool"
                  ? "Private capture only — not sent externally"
                  : g.accepted_at
                    ? "SMTP accepted — mailbox receipt unconfirmed"
                    : "Delivery recorded"
                : (g.delivery_status ?? "Pending")}
            </p>
            {g.status !== "revoked" && (
              <form
                className="mt-4 space-y-3"
                onSubmit={(e) => {
                  e.preventDefault();
                  const f = new FormData(e.currentTarget);
                  void run(async () => {
                    await authRequest("/administration/complimentary", {
                      action: "status",
                      id: g.id,
                      status: String(f.get("status")),
                      justification: String(f.get("justification")),
                    });
                    await load();
                    setMessage("Authorization updated.");
                    setStatusTarget("");
                  });
                }}
              >
                <Button
                  type="button"
                  variant="outline"
                  onClick={() =>
                    setStatusTarget(statusTarget === g.id ? "" : g.id)
                  }
                >
                  Manage access
                </Button>
                {statusTarget === g.id && (
                  <>
                    <select
                      name="status"
                      className="min-h-11 w-full rounded-lg border p-3"
                    >
                      <option value="suspended">Suspend</option>
                      <option value="active">Restore</option>
                      <option value="revoked">Permanently revoke</option>
                    </select>
                    <Label>
                      Justification
                      <Input
                        name="justification"
                        minLength={20}
                        maxLength={1000}
                        required
                      />
                    </Label>
                    <Button disabled={busy}>Confirm access change</Button>
                  </>
                )}
              </form>
            )}
          </article>
        ))}
      </section>
    </div>
  );
}
