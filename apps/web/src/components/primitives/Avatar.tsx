import * as React from "react";
import { cn } from "@/lib/cn";

const sizes = {
  xs: "size-8 text-xs",
  sm: "size-10 text-sm",
  md: "size-12 text-base",
  lg: "size-[52px] text-lg",
  xl: "size-16 text-xl",
} as const;

export interface AvatarProps {
  src?: string;
  alt?: string;
  initials?: string;
  /** CSS background for the initials fallback (solid or gradient, often data-driven) */
  background?: string;
  size?: keyof typeof sizes;
  className?: string;
}

export function Avatar({ src, alt = "", initials, background, size = "md", className }: AvatarProps) {
  return (
    <span
      className={cn(
        "relative inline-flex shrink-0 items-center justify-center overflow-hidden rounded-full",
        "font-heading font-bold text-white",
        sizes[size],
        className,
      )}
      style={!src ? { background: background ?? "linear-gradient(135deg,var(--aivo-primary-light),var(--aivo-primary))" } : undefined}
    >
      {src ? (
        <img src={src} alt={alt} className="size-full object-cover" />
      ) : (
        // Painted via ::before so the initials are visible but not a DOM text
        // node: axe label-content-name-mismatch counts visible text nodes
        // (aria-hidden included) when comparing against a control's
        // accessible name, which made labeled avatar buttons unfixable.
        <span aria-hidden data-initials={initials} className="before:content-[attr(data-initials)]" />
      )}
      {src ? null : <span className="sr-only">{alt}</span>}
    </span>
  );
}
