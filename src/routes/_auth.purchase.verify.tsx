import { createFileRoute } from "@tanstack/react-router";
import { VerificationPage } from "@/components/platform/PurchasePages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/purchase/verify")({
  head: () => privatePageHead("Verify purchase email"),
  component: VerificationPage,
});
