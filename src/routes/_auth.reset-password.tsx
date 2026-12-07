import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/reset-password")({
  head: () => privatePageHead("Reset password"),
  component: () => <AuthPage mode="reset" />,
});
