import { createFileRoute, Outlet } from "@tanstack/react-router";
import { privatePageHead } from "@/lib/routes";

export const Route = createFileRoute("/app/task-manager")({
  component: Outlet,
  head: () => privatePageHead("Task Manager"),
});
