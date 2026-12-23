import { createFileRoute } from "@tanstack/react-router";
import { useEffect } from "react";
import { privatePageHead } from "@/lib/routes";
export const Route = createFileRoute("/testing")({
  head: () => privatePageHead("Product Testing"),
  component: TestingRedirect,
});
function TestingRedirect() {
  useEffect(() => window.location.replace("/admin/products?view=testing"), []);
  return (
    <p className="p-8">
      Product Testing is now inside Products Administration.
    </p>
  );
}
