import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import LogoImage from "@/assets/logo-white.png";
import FullLogo from "@/assets/blitz-new-logo.png";

export function Logo({
  className,
  compact = false,
  variant = "light",
}: {
  className?: string;
  compact?: boolean;
  variant?: "light" | "dark";
}) {
  if (variant === "dark")
    return (
      <Link
        to="/"
        aria-label="Blitz Elements home"
        className={cn(
          "inline-flex max-w-full shrink-0 items-center bg-white px-3 py-2",
          compact ? "w-16" : "w-48",
          className,
        )}
      >
        <img
          src={FullLogo}
          alt="Blitz Elements"
          className={cn("w-full object-contain", compact ? "h-10" : "h-32")}
        />
      </Link>
    );
  return (
    <Link
      to="/"
      className={cn("group flex items-center gap-2.5", className)}
      aria-label="BlitzElement home"
    >
      <img src={LogoImage} alt="" className="h-12 w-12 object-contain" />

      {!compact && (
        <span
          className={cn("font-display text-lg font-semibold tracking-tight")}
        >
          Blitz <span className="text-gradient">Elements</span>
        </span>
      )}
    </Link>
  );
}
