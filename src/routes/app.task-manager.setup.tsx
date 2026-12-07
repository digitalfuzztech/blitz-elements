import { createFileRoute } from "@tanstack/react-router";
import { SetupPage } from "@/components/task-manager/SetupPage";
import {
  AccessDenied,
  AppErrorState,
} from "@/components/task-manager/PageStates";
import { guardRoute } from "@/lib/route-access";
import { privatePageHead } from "@/lib/routes";

export const Route = createFileRoute("/app/task-manager/setup")({
  beforeLoad: ({ context, location }) =>
    guardRoute(
      context.access,
      "owner-setup",
      new URLSearchParams(location.searchStr).get("product") ===
        "whatsapp-ai-chatbot"
        ? "whatsapp-ai-chatbot"
        : "task-manager",
    ),
  head: () => privatePageHead("Business setup"),
  component: OwnerSetup,
  errorComponent: AppErrorState,
});

function OwnerSetup() {
  const { accessDecision } = Route.useRouteContext();
  return accessDecision === "denied" ? <AccessDenied /> : <SetupPage />;
}
