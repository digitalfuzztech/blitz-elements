import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/security/verify")({
  head: () => privatePageHead("Blitz account security"),
  component: () => <AuthPage mode="verify" />,
});
