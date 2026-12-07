import { createFileRoute } from "@tanstack/react-router";
import { ProjectsPage } from "@/components/task-manager/FoundationPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/app/task-manager/_business/projects")({
  head: () => privatePageHead("Projects"),
  component: ProjectsPage,
});
