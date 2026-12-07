import { createFileRoute } from "@tanstack/react-router";
import { AppShell } from "@/components/task-manager/AppShell";
import {
  AccessDenied,
  AppErrorState,
  PageSkeleton,
} from "@/components/task-manager/PageStates";
import { guardRoute } from "@/lib/route-access";

export const Route = createFileRoute("/app/task-manager/_business")({
  beforeLoad: ({ context }) =>
    guardRoute(context.access, "business", "task-manager"),
  component: BusinessLayout,
  pendingComponent: PageSkeleton,
  errorComponent: AppErrorState,
});

function BusinessLayout() {
  const { accessDecision } = Route.useRouteContext();
  return accessDecision === "denied" ? <AccessDenied /> : <AppShell />;
}
