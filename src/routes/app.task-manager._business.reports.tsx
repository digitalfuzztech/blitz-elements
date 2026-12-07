import { createFileRoute } from "@tanstack/react-router";
import { ReportsPage } from "@/components/task-manager/FoundationPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/app/task-manager/_business/reports")({
  head: () => privatePageHead("Reports"),
  component: ReportsPage,
});
