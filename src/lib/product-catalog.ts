import contract from "../../backend/resources/product-catalog.json" with { type: "json" };
export type ProductId =
  "task-manager" | "whatsapp-ai-chatbot" | "ai-powered-crm" | "all-in-one";
export type ProductLifecycle =
  "planned" | "development" | "pilot" | "available" | "disabled";
export type ProductDefinition = {
  id: ProductId;
  name: string;
  icon: string;
  description: string;
  lifecycle: ProductLifecycle;
  operational: boolean;
  appPath: string | null;
};
// Registration defaults only. Runtime availability and grants come from PHP.
export const productCatalog = contract.products as ProductDefinition[];
export const featureIds: readonly string[] = Object.values(
  contract.features,
).flat();
export const limitIds: readonly string[] = contract.limits;
export type LimitState =
  "unconfigured" | "disabled" | "limited" | "unlimited" | "conflict";
export type FeatureEligibility = {
  feature: string;
  businessId: string;
  eligible: boolean;
  operational: boolean;
  reason: string;
  limits: Record<string, { state: LimitState; value: string | null }>;
};
export function productAppPath(code: string): string | null {
  return productCatalog.find((p) => p.id === code)?.appPath ?? null;
}
