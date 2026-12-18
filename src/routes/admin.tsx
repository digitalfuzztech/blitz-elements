import { createFileRoute, Outlet } from "@tanstack/react-router";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/admin")({
  head: () => privatePageHead("Blitz administration"),
  component: Outlet,
});
