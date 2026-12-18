import { useState } from "react";
import { UserRound, ChevronDown } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { usePublicSession, sessionDestination } from "@/lib/public-session";
import { authRequest } from "@/lib/central-auth";
export function AccountMenu() {
  const state = usePublicSession();
  const [error, setError] = useState("");
  return (
    <div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <Button
            variant="outline"
            aria-label="Open Blitz Elements account menu"
          >
            <UserRound aria-hidden />
            <span className="hidden sm:inline">Account</span>
            <ChevronDown aria-hidden />
          </Button>
        </DropdownMenuTrigger>
        <DropdownMenuContent align="end">
          <DropdownMenuLabel>
            {state?.stage === "active"
              ? state.context?.name
              : state
                ? "Account access"
                : "Checking session..."}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <a href={sessionDestination(state)}>
              {state?.stage === "active"
                ? "Dashboard"
                : state?.stage === "challenge" || state?.stage === "enroll"
                  ? "Continue sign-in"
                  : "Login"}
            </a>
          </DropdownMenuItem>
          {state?.stage === "active" && (
            <>
              <DropdownMenuItem asChild>
                <a href="/account/security">Security settings</a>
              </DropdownMenuItem>
              <DropdownMenuItem
                onSelect={() => {
                  void authRequest("/auth/logout", {})
                    .then(() => window.location.assign("/"))
                    .catch((e) => setError(e.message));
                }}
              >
                Sign out
              </DropdownMenuItem>
            </>
          )}
          <DropdownMenuItem asChild>
            <a href="/">Public website</a>
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && <p role="alert">{error}</p>}
    </div>
  );
}
