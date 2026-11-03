import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

/* --------------------------------- Button --------------------------------- */

type ButtonVariant = "primary" | "secondary" | "ghost" | "dark";
type ButtonSize = "sm" | "md" | "lg";

const btnBase =
  "inline-flex items-center justify-center gap-2 select-none whitespace-nowrap rounded-pill font-semibold " +
  "transition-all duration-fast ease-out disabled:opacity-60 disabled:pointer-events-none " +
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2";

const btnVariants: Record<ButtonVariant, string> = {
  primary: "bg-action hover:bg-action-hover text-action-fg",
  secondary: "bg-canvas text-primary border border-primary-light/60 hover:bg-primary/5",
  ghost: "bg-transparent text-muted hover:text-primary",
  dark: "bg-slate-900 text-action-fg hover:bg-slate-800",
};

const btnSizes: Record<ButtonSize, string> = {
  sm: "h-10 px-4 text-sm",
  md: "min-h-[44px] px-[22px] py-2.5 text-base",
  lg: "min-h-[52px] px-7 text-lg",
};

type ButtonOwnProps = { variant?: ButtonVariant; size?: ButtonSize; className?: string; children: React.ReactNode };

export function Button(
  props: ButtonOwnProps & ({ href: string } & React.AnchorHTMLAttributes<HTMLAnchorElement> | { href?: undefined } & React.ButtonHTMLAttributes<HTMLButtonElement>),
) {
  const { variant = "primary", size = "md", className, children, ...rest } = props;
  const classes = cn(btnBase, btnVariants[variant], btnSizes[size], className);
  if ("href" in props && props.href) {
    const { href, ...anchorRest } = rest as React.AnchorHTMLAttributes<HTMLAnchorElement> & { href: string };
    const external = href.startsWith("http");
    if (external) {
      return <a href={href} className={classes} {...anchorRest}>{children}</a>;
    }
    return <Link href={href} className={classes} {...anchorRest}>{children}</Link>;
  }
  return <button className={classes} {...(rest as React.ButtonHTMLAttributes<HTMLButtonElement>)}>{children}</button>;
}

/* ---------------------------------- Card ---------------------------------- */

export function Card({ className, children, as: Tag = "div", ...rest }: React.HTMLAttributes<HTMLElement> & { as?: React.ElementType }) {
  return (
    <Tag className={cn("rounded-md border border-default bg-canvas", className)} {...rest}>
      {children}
    </Tag>
  );
}

/* --------------------------------- Badge ---------------------------------- */

export function Badge({ children, tone = "neutral", className }: { children: React.ReactNode; tone?: "neutral" | "primary" | "success" | "warning"; className?: string }) {
  const tones: Record<string, string> = {
    neutral: "bg-surface-hover text-muted",
    primary: "bg-surface-hover text-ink",
    success: "bg-[var(--status-ok-bg)] text-[var(--status-ok-fg)]",
    warning: "bg-[var(--status-warn-bg)] text-[var(--status-warn-fg)]",
  };
  return (
    <span className={cn("inline-flex items-center gap-1 rounded-pill px-2.5 py-1 text-xs font-bold", tones[tone], className)}>
      {children}
    </span>
  );
}

/* -------------------------------- Container -------------------------------- */

export function Container({ className, children }: { className?: string; children: React.ReactNode }) {
  return <div className={cn("mx-auto w-full max-w-[1080px] px-6", className)}>{children}</div>;
}
