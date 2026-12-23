import { createFileRoute } from "@tanstack/react-router";
import { AccountActivationPage } from "@/components/platform/RecoveryPages";
export const Route = createFileRoute("/_auth/account-activation")({
  component: AccountActivationPage,
});
