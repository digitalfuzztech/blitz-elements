import { Link } from "@tanstack/react-router";
import { ChevronDown, UserRound } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuLabel,
  DropdownMenuSeparator,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
import { routes } from "@/lib/routes";
import { api } from "@/lib/api";
import { useAccount } from "./useAccount";
import { useState } from "react";

export function AccountMenu() {
  const account = useAccount();
  const user = account.data?.user;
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
            {user?.name ?? "Account unavailable"}
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          <DropdownMenuItem asChild>
            <Link to={routes.portal}>My Products</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to={routes.portal} hash="account">
              Profile and security
            </Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to={routes.login}>Login to Blitz Elements</Link>
          </DropdownMenuItem>
          <DropdownMenuItem asChild>
            <Link to={routes.home}>Public website</Link>
          </DropdownMenuItem>
          {user && (
            <DropdownMenuItem
              onSelect={() => {
                void api("/auth/logout", { method: "POST" })
                  .then(async () => {
                    await account.refresh();
                    window.location.assign("/login");
                  })
                  .catch((e: Error) => setError(e.message));
              }}
            >
              Sign out
            </DropdownMenuItem>
          )}
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <p role="alert" className="mt-2 text-sm">
          {error}
        </p>
      )}
    </div>
  );
}
