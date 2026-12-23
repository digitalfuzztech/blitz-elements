import { createFileRoute } from "@tanstack/react-router";
import { WorkspacePage } from "@/components/platform/WorkspacePage";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/business")({
  head: () => privatePageHead("Business overview"),
  component: WorkspacePage,
});
