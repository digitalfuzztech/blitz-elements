import { createFileRoute, redirect } from "@tanstack/react-router";
import { routes } from "@/lib/routes";
export const Route = createFileRoute("/app/reports")({
  beforeLoad: () => {
    throw redirect({ to: routes.reports, replace: true });
  },
});
