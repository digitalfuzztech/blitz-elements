import { createFileRoute } from "@tanstack/react-router";
import { useEffect, useState } from "react";
import { authRequest, type AuthState } from "@/lib/central-auth";
import { sessionDestination } from "@/lib/public-session";

export const Route = createFileRoute("/admin/")({
  component: AdministrationEntry,
});

function AdministrationEntry() {
  const [error, setError] = useState(false);
  useEffect(() => {
    authRequest<AuthState>("/auth/session")
      .then((state) => window.location.replace(sessionDestination(state)))
      .catch(() => setError(true));
  }, []);
  return (
    <main id="main" className="mx-auto max-w-xl space-y-5 p-8">
      <h1 className="text-2xl font-semibold">Blitz administration</h1>
      <p role="status">
        {error
          ? "Sign in to continue to your authorized workspace."
          : "Checking your account access..."}
      </p>
      <a className="text-primary underline" href="/login">
        Sign in
      </a>
    </main>
  );
}
