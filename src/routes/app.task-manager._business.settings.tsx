import { createFileRoute } from "@tanstack/react-router";
import { SettingsPage } from "@/components/task-manager/FoundationPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/app/task-manager/_business/settings")({
  head: () => privatePageHead("Settings"),
  component: SettingsPage,
});
