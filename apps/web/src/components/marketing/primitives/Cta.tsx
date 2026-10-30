import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

/**
 * Marketing CTA. One component so the CTA matrix cannot drift:
 * docs/design/marketing-gtm-aligned-v2.md §9.
 *
 * `primary` carries the purple-tinted drop shadow (never neutral gray) and the
 * brand gradient. `secondary` adapts to the surface it sits on. `tertiary` is a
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
  "inline-flex items-center justify-center gap-1.5 max-w-full text-center sm:whitespace-nowrap rounded-action font-body font-bold transition duration-fast ease-out hit-target";

const SIZES: Record<Size, string> = {
  hero: "px-[26px] py-3.5 text-base",
  default: "px-6 py-[13px] text-[15px]",
  compact: "px-5 py-3 text-[13.5px]",
  header: "px-[18px] py-2.5 text-sm",
};

const VARIANTS: Record<Variant, Record<Surface, string>> = {
  primary: {
    light: "bg-gradient-primary-br action-primary text-ink-inverse shadow-purple hover:-translate-y-0.5 hover:shadow-purple-lg",
    dark: "bg-gradient-primary-br action-primary text-ink-inverse shadow-purple hover:-translate-y-0.5 hover:shadow-purple-lg",
  },
  secondary: {
    light: "border-[1.5px] border-default bg-card text-ink hover:bg-surface-hover",
    dark: "border-[1.5px] border-glass-cta bg-glass-weak text-ink-inverse hover:bg-glass",
  },
  tertiary: {
    light: "text-primary hover:text-primary-dark px-0 py-2",
    dark: "text-primary-light hover:text-ink-inverse px-0 py-2",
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
