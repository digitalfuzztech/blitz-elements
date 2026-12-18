import { useState } from "react";
import {
  ChevronDown,
  UserRound,
  ShieldCheck,
  Monitor,
  Globe,
  LogOut,
  ShieldOff,
} from "lucide-react";
import {
  DropdownMenu,
  DropdownMenuTrigger,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuSeparator,
  DropdownMenuLabel,
} from "@/components/ui/dropdown-menu";
import { authRequest, type AuthContext } from "@/lib/central-auth";
export function AuthenticatedAccountMenu({
  context,
  profileHref,
}: {
  context: AuthContext;
  profileHref: string;
}) {
  const [error, setError] = useState("");
  const [busy, setBusy] = useState(false);
  const role = context.role.replaceAll("_", " ");
  const initials = context.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((p) => p[0])
    .join("")
    .toUpperCase();
  async function logout(forget: boolean) {
    setBusy(true);
    try {
      await authRequest(forget ? "/auth/logout-forget" : "/auth/logout", {});
      window.location.assign("/login");
    } catch {
      setError("Unable to sign out. Please try again.");
      setBusy(false);
    }
  }
  return (
    <div>
      <DropdownMenu>
        <DropdownMenuTrigger asChild>
          <button
            type="button"
            aria-label="Account menu"
            className="flex max-w-full items-center gap-2 rounded-xl border border-transparent p-1.5 text-left transition-colors hover:border-slate-200 hover:bg-slate-50 focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-600 data-[state=open]:bg-slate-100"
          >
            <span className="grid h-9 w-9 shrink-0 place-items-center rounded-full bg-orange-100 text-sm font-semibold text-orange-800">
              {initials}
            </span>
            <span className="hidden min-w-0 sm:block">
              <span className="block max-w-40 truncate text-sm font-semibold">
                {context.name}
              </span>
              <span className="block text-xs capitalize text-slate-500">
                {role}
              </span>
            </span>
            <ChevronDown size={15} className="text-slate-500" />
          </button>
        </DropdownMenuTrigger>
        <DropdownMenuContent
          align="end"
          sideOffset={10}
          collisionPadding={12}
          className="w-80 max-w-[calc(100vw-24px)] rounded-2xl bg-white p-2 text-slate-900 shadow-xl"
        >
          <DropdownMenuLabel className="p-3 font-normal">
            <p className="font-semibold">{context.name}</p>
            <p className="mt-1 break-all text-xs text-slate-500">
              {context.identifier}
            </p>
            <p className="mt-2 text-xs capitalize text-orange-800">{role}</p>
            <p className="mt-2 flex items-center gap-1.5 text-xs text-slate-500">
              <ShieldCheck size={14} />
              {context.assurance === "password+trusted_device"
                ? "Trusted device verified"
                : "Two-factor authentication verified"}
            </p>
          </DropdownMenuLabel>
          <DropdownMenuSeparator />
          {[
            [UserRound, "My Profile", profileHref],
            [ShieldCheck, "Security Settings", "/account/security"],
            [Monitor, "Trusted Devices", "/account/security#trusted-devices"],
            [Globe, "Visit Website", "/"],
          ].map(([Icon, label, href]) => {
            const Mark = Icon as typeof UserRound;
            return (
              <DropdownMenuItem
                key={String(label)}
                asChild
                className="gap-3 rounded-lg px-3 py-2.5"
              >
                <a href={String(href)}>
                  <Mark size={17} />
                  {String(label)}
                </a>
              </DropdownMenuItem>
            );
          })}
          <DropdownMenuSeparator />
          <DropdownMenuItem
            disabled={busy}
            onSelect={() => void logout(false)}
            className="gap-3 rounded-lg px-3 py-2.5 text-red-700 focus:text-red-800"
          >
            <LogOut size={17} />
            Sign Out
          </DropdownMenuItem>
          <DropdownMenuItem
            disabled={busy}
            onSelect={() => void logout(true)}
            className="gap-3 rounded-lg px-3 py-2.5"
          >
            <ShieldOff size={17} />
            Sign out and forget this device
          </DropdownMenuItem>
        </DropdownMenuContent>
      </DropdownMenu>
      {error && (
        <p role="alert" className="text-xs text-red-700">
          {error}
        </p>
      )}
    </div>
  );
}
