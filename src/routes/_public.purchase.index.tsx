import { createFileRoute } from "@tanstack/react-router";
import { PurchasePage } from "@/components/platform/PurchasePages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_public/purchase/")({
  head: () => privatePageHead("Development checkout"),
  component: PurchasePage,
});
