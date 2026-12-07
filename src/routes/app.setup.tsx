import { createFileRoute, redirect } from "@tanstack/react-router";
import { routes } from "@/lib/routes";
export const Route = createFileRoute("/app/setup")({
  beforeLoad: () => {
    throw redirect({ to: routes.setup, replace: true });
  },
});
