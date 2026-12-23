import { createFileRoute } from "@tanstack/react-router";
import { OnboardingPage } from "@/components/platform/PurchasePages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/onboarding")({
  head: () => privatePageHead("Business setup"),
  component: OnboardingPage,
});
