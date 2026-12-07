import { createFileRoute } from "@tanstack/react-router";
import { TasksPage } from "@/components/task-manager/FoundationPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/app/task-manager/_business/tasks")({
  head: () => privatePageHead("My tasks"),
  component: TasksPage,
});
