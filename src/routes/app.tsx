import { createFileRoute, Outlet } from "@tanstack/react-router";
import { privatePageHead } from "@/lib/routes";

// Shared URL parent only: owner onboarding and business UI have separate guards/layouts.
export const Route = createFileRoute("/app")({
  component: Outlet,
  head: () => privatePageHead("Products"),
});
