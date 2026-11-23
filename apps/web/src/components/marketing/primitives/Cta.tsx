import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * Marketing CTA. One component so the CTA matrix cannot drift:
 * docs/design/marketing-gtm-aligned-v2.md §9.
 *
 * `primary` uses the ink action color. `secondary` adapts to the surface it sits on. `tertiary` is a
 * text link with a trailing arrow that flips under RTL automatically because it
 * is rendered inline with the label rather than absolutely positioned.
 *
 * Sizing matches the designs exactly (PIXEL-SPEC §5): hero 14/26 at 16px,
 * default 13/24 at 15px, compact 11–12/20 at 13.5px, header 9/18 at 14px.
 */

type Variant = "primary" | "secondary" | "tertiary";
type Size = "hero" | "default" | "compact" | "header";
type Surface = "light" | "dark";

const BASE =
  "inline-flex items-center justify-center gap-1.5 max-w-full text-center sm:whitespace-nowrap rounded-full font-body font-bold transition duration-fast ease-out motion-reduce:transition-none hit-target focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

const SIZES: Record<Size, string> = {
  hero: "px-[26px] py-3.5 text-base",
  default: "px-6 py-[13px] text-base",
  compact: "px-5 py-3 text-sm",
  header: "px-[18px] py-2.5 text-sm",
};

const VARIANTS: Record<Variant, Record<Surface, string>> = {
  primary: {
    light: "bg-action text-action-fg hover:bg-action-hover",
    dark: "bg-canvas text-ink hover:bg-card",
  },
  secondary: {
    light: "border border-default bg-card text-ink hover:border-action hover:text-action",
    dark: "border border-white/40 bg-transparent text-white hover:bg-white/10",
  },
  tertiary: {
    light: "text-action underline underline-offset-4 hover:text-action-hover px-0 py-2",
    dark: "text-white underline underline-offset-4 hover:text-canvas px-0 py-2",
  },
};

export interface CtaProps {
  href: string;
  children: React.ReactNode;
  variant?: Variant;
  size?: Size;
  surface?: Surface;
  /** Renders a trailing arrow. Default true for tertiary, false otherwise. */
  arrow?: boolean;
  /** Absolute cross-host link (app host auth routes) — opens in the same tab, no prefetch. */
  external?: boolean;
  className?: string;
  onClick?: () => void;
  /** Accessible name when the visible label is not self-describing in context. */
  ariaLabel?: string;
}

export function Cta({
  href,
  children,
  variant = "primary",
  size = "default",
  surface = "light",
  arrow,
  external = false,
  className = "",
  onClick,
  ariaLabel,
}: CtaProps) {
  const showArrow = arrow ?? variant === "tertiary";
  const classes = [
    BASE,
    variant === "tertiary" ? "" : SIZES[size],
    VARIANTS[variant][surface],
    className,
  ]
    .filter(Boolean)
    .join(" ");

  const content = (
    <>
      {children}
      {showArrow ? <ArrowRight className="size-4 shrink-0 rtl:rotate-180" aria-hidden /> : null}
    </>
  );

  // Auth and app-host routes must be absolute (design contract 02/D3), so they
  // bypass next/link's client router rather than leaning on a middleware 308.
  if (external) {
    return (
      <a href={href} className={classes} onClick={onClick} aria-label={ariaLabel}>
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={classes} onClick={onClick} aria-label={ariaLabel}>
      {content}
    </Link>
  );
}
