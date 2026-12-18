import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/verify-contact")({
  head: () => privatePageHead("Verify contact email"),
  component: () => <AuthPage mode="contact" />,
});
