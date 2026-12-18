import { createFileRoute } from "@tanstack/react-router";
import { AuthPage } from "@/components/platform/AuthPages";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/_auth/account/verify/$role")({
  head: () => privatePageHead("Blitz authenticated identity"),
  component: RolePage,
});
function RolePage() {
  const { role } = Route.useParams();
  return <AuthPage mode="landing" role={role} />;
}
