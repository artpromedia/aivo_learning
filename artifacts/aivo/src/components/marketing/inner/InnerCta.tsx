import * as React from "react";
import Link from "next/link";
import { ArrowRight } from "lucide-react";

type Variant = "primary" | "secondary" | "tertiary";
type Size = "hero" | "default";

const FOCUS =
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

export function InnerCta({
  href,
  children,
  variant = "primary",
  size = "default",
  arrow,
  external = false,
  className = "",
}: {
  href: string;
  children: React.ReactNode;
  variant?: Variant;
  size?: Size;
  arrow?: boolean;
  external?: boolean;
  className?: string;
}) {
  const showArrow = arrow ?? variant === "tertiary";
  const classes = [
    "inline-flex min-h-[44px] max-w-full items-center justify-center gap-2 rounded-action font-body font-bold transition motion-reduce:transition-none",
    variant === "primary"
      ? "action-primary bg-action text-action-fg hover:bg-action-hover"
      : variant === "secondary"
        ? "border border-default bg-card text-ink hover:bg-surface-hover"
        : "text-ink underline-offset-2 hover:underline",
    size === "hero" ? "px-6 py-3 text-base" : "px-4 py-2.5 text-sm",
    FOCUS,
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

  if (external) {
    return (
      <a href={href} className={classes}>
        {content}
      </a>
    );
  }

  return (
    <Link href={href} className={classes}>
      {content}
    </Link>
  );
}
