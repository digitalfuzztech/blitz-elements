import { createFileRoute } from "@tanstack/react-router";
import { OverviewPage } from "@/components/task-manager/FoundationPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/app/task-manager/_business/")({
  head: () => privatePageHead("Overview"),
  component: OverviewPage,
});
