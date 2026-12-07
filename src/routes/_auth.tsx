import { createFileRoute } from "@tanstack/react-router";
import { AuthLayout } from "@/components/platform/AuthLayout";
import { privatePageHead } from "@/lib/routes";

export const Route = createFileRoute("/_auth")({
  component: AuthLayout,
  head: () => privatePageHead("Account access"),
});
