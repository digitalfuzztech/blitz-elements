import { useEffect, useState } from "react";
import { authRequest, type AuthState } from "@/lib/central-auth";
const codes: Record<string, string> = {
  "whatsapp-automation": "whatsapp-ai-chatbot",
  "ai-powered-crm": "ai-crm",
  "all-in-one": "all-in-one",
  "task-manager": "task-manager",
};
let plansPromise: Promise<{ plans: { product_code: string }[] }> | undefined;
export function PurchaseAction({ slug }: { slug: string }) {
  const [available, setAvailable] = useState(false);
  const code = codes[slug] ?? slug;
  useEffect(() => {
    let active = true;
    plansPromise ??= (async () => {
      const state = await authRequest<AuthState>("/auth/session");
      return state.phase3
        ? authRequest<{ plans: { product_code: string }[] }>("/phase3/plans")
        : { plans: [] };
    })().catch(() => ({ plans: [] }));
    void plansPromise.then((result) => {
      if (active)
        setAvailable(result.plans.some((p) => p.product_code === code));
    });
    return () => {
      active = false;
    };
  }, [code]);
  if (!available) return null;
  return (
    <a
      href={`/purchase?product=${encodeURIComponent(code)}`}
      className="mt-4 inline-flex min-h-11 items-center justify-center rounded-full bg-orange-600 px-6 py-3 text-sm font-semibold text-white transition-colors hover:bg-orange-700 focus-visible:outline-2 focus-visible:outline-orange-500"
    >
      Choose Your Plan
    </a>
  );
}
