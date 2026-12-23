import { createFileRoute } from "@tanstack/react-router";
import { RecoveryAssistancePage } from "@/components/platform/RecoveryPages";
export const Route = createFileRoute("/_auth/recovery-assistance")({
  component: RecoveryAssistancePage,
});
