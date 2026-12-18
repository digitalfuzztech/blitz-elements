import { createFileRoute } from "@tanstack/react-router";
import { AdministrationPage } from "@/components/platform/AdministrationPage";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/admin/internal")({
  head: () => privatePageHead("Blitz administration"),
  component: () => <AdministrationPage family="internal" />,
});
