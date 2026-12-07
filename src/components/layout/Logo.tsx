import { Link } from "@tanstack/react-router";
import { cn } from "@/lib/utils";
import LogoImage from "@/assets/logo-white.png";

export function Logo({
  className,
  compact = false,
  variant = "light",
}: {
  className?: string;
  compact?: boolean;
  variant?: "light" | "dark";
}) {
  return (
    <Link
      to="/"
      className={cn("group flex items-center gap-2.5", className)}
      aria-label="BlitzElement home"
    >

        <img src={LogoImage} alt="" className="h-12 w-12 object-contain" />

      {!compact && (
        <span
          className={cn(
            "font-display text-lg font-semibold tracking-tight",
            variant === "dark" && "text-white",
          )}
        >
          Blitz{" "}
          <span
            className={variant === "dark" ? "text-primary" : "text-gradient"}
          >
            Elements
          </span>
        </span>
      )}
    </Link>
  );
}
