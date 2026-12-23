import { createFileRoute } from "@tanstack/react-router";
import { ContinuationPage } from "@/components/platform/PurchasePages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/request-password")({
  head: () => privatePageHead("Request Password"),
  component: ContinuationPage,
});
