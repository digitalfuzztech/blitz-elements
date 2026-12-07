import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/auth/complete")({
  head: () => privatePageHead("Complete account access"),
  component: () => <AuthPage mode="complete" />,
});
