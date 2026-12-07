import { createFileRoute, redirect } from "@tanstack/react-router";
import { routes } from "@/lib/routes";
export const Route = createFileRoute("/app/")({
  beforeLoad: () => {
    throw redirect({ to: routes.portal, replace: true });
  },
});
