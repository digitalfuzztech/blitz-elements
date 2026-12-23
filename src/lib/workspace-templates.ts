import { businessIndustries, businessNiches } from "./business-industries.ts";
// Presentation descriptors only. Product widgets must provide their own data,
// entitlement checks and release gates when those products are implemented.
export function workspaceTemplate(key: string) {
  const niche = businessNiches.find((n) => n.id === key),
    label = businessIndustries.find((i) => i[0] === key)?.[1] ?? "Business";
  return {
    id: niche?.group ?? key,
    title: label + " overview",
    industry: label,
    productHeading: `Products for your ${label.toLowerCase()} workspace`,
    sections: ([
      "beauty-care",
      "healthcare",
      "beauty",
      "health",
      "professional",
    ].includes(niche?.group ?? key)
      ? ["activity", "products"]
      : ["products", "activity"]) as ("activity" | "products")[],
    widgets: [
      "identity",
      "products",
      "subscription",
      "activity",
      "security",
    ] as const,
  };
}
