import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/forgot-password")({
  head: () => privatePageHead("Forgot password"),
  component: () => <AuthPage mode="forgot" />,
});
