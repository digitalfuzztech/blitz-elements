import { createFileRoute, redirect } from "@tanstack/react-router";
import { routes } from "@/lib/routes";
export const Route = createFileRoute("/app/tasks")({
  beforeLoad: () => {
    throw redirect({ to: routes.tasks, replace: true });
  },
});
