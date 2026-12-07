import { createFileRoute, redirect } from "@tanstack/react-router";
import { routes } from "@/lib/routes";
export const Route = createFileRoute("/app/settings")({
  beforeLoad: () => {
    throw redirect({ to: routes.settings, replace: true });
  },
});
