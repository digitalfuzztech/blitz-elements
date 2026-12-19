import { Link } from "@tanstack/react-router";
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";
import FullColor from "@/assets/optimized/blitz-color-384.webp";
import WhiteLogo from "@/assets/optimized/blitz-white-384.webp";
import BrandIcon from "@/assets/optimized/blitz-icon-384.webp";
type BrandVariant = "light-background" | "dark-background" | "icon";
export function BrandImage({
  variant = "light-background",
  alt = "Blitz Elements",
  ...props
}: Omit<ComponentProps<"img">, "src"> & { variant?: BrandVariant }) {
  return (
    <img
      {...props}
      src={
        variant === "icon"
          ? BrandIcon
          : variant === "dark-background"
            ? WhiteLogo
            : FullColor
      }
      alt={alt}
    />
  );
}
export function Logo({
  className,
  compact = false,
  variant = "light-background",
  loading,
}: {
  className?: string;
  compact?: boolean;
  loading?: "lazy" | "eager";
  variant?: BrandVariant | "light" | "dark";
}) {
  const surface =
    variant === "dark"
      ? "dark-background"
      : variant === "light"
        ? "light-background"
        : variant;
  return (
    <Link
      to="/"
      aria-label="Blitz Elements home"
      className={cn(
        "inline-flex max-w-full shrink-0 items-center justify-center focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500",
        compact
          ? "h-14 w-14"
          : surface === "dark-background"
            ? "h-40 w-40"
            : "h-16 w-16",
        className,
      )}
    >
      <BrandImage
        variant={surface}
        loading={loading}
        decoding="async"
        alt=""
        width={1280}
        height={1280}
        className="block h-full w-full object-contain"
      />
    </Link>
  );
}

/** Approved original header composition; full logos elsewhere stay unchanged. */
export function HeaderBrand() {
  return (
    <Link
      to="/"
      aria-label="Blitz Elements home"
      className="group flex shrink-0 items-center gap-2.5 whitespace-nowrap focus-visible:outline focus-visible:outline-2 focus-visible:outline-orange-500"
    >
      <BrandImage
        variant="icon"
        alt=""
        width={48}
        height={48}
        className="h-12 w-12 object-contain"
      />
      <span className="font-display text-lg font-semibold tracking-tight">
        Blitz <span className="text-gradient">Elements</span>
      </span>
    </Link>
  );
}
