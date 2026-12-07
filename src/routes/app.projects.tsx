import { createFileRoute, redirect } from "@tanstack/react-router";
import { routes } from "@/lib/routes";
export const Route = createFileRoute("/app/projects")({
  beforeLoad: () => {
    throw redirect({ to: routes.projects, replace: true });
  },
});
