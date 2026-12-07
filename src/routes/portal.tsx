import { createFileRoute } from "@tanstack/react-router";
import { PortalPage } from "@/components/platform/PortalPage";
import { AccessDenied } from "@/components/task-manager/PageStates";
import { guardRoute } from "@/lib/route-access";
import { privatePageHead, routes } from "@/lib/routes";

export const Route = createFileRoute("/portal")({
  beforeLoad: ({ context }) => guardRoute(context.access, "portal"),
  head: () => privatePageHead("My Products"),
  component: CustomerPortal,
});

function CustomerPortal() {
  const { accessDecision } = Route.useRouteContext();
  return accessDecision === "denied" ? (
    <AccessDenied returnTo={routes.home} returnLabel="Public website" />
  ) : (
    <PortalPage />
  );
}
