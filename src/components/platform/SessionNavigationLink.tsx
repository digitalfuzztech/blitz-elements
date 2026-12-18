import { ArrowRight } from "lucide-react";
import { usePublicSession, sessionDestination } from "@/lib/public-session";
export function SessionNavigationLink({
  className,
  onClick,
}: {
  className?: string;
  onClick?: () => void;
}) {
  const state = usePublicSession();
  if (!state)
    return (
      <span
        className={className}
        aria-label="Checking account session"
        aria-busy="true"
      >
        Account
      </span>
    );
  return (
    <a href={sessionDestination(state)} className={className} onClick={onClick}>
      {state.stage === "active"
        ? "Dashboard"
        : state.stage === "anonymous"
          ? "Login"
          : "Continue sign-in"}
      <ArrowRight
        className="h-3.5 w-3.5 transition-transform group-hover:translate-x-0.5"
        aria-hidden
      />
    </a>
  );
}
