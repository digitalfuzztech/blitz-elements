import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/login")({
  head: () => privatePageHead("Login to Blitz Elements"),
  component: () => <AuthPage mode="login" />,
});
