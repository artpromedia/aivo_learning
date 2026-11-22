import * as React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "dark" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

const base =
  "inline-flex items-center justify-center gap-2 select-none whitespace-nowrap " +
  "transition-all duration-fast ease-out disabled:opacity-60 disabled:pointer-events-none " +
  "focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-action";

const variants: Record<ButtonVariant, string> = {
  primary:
    "bg-gradient-primary action-primary text-white font-heading font-semibold shadow-purple hover:-translate-y-0.5 hover:brightness-[1.03]",
  secondary:
    "bg-card text-action font-body font-extrabold border border-default hover:bg-surface-hover",
  ghost:
    "bg-card text-muted-strong font-body font-extrabold border border-default hover:bg-surface",
  outline: "bg-card text-ink font-body font-extrabold border border-default hover:bg-surface",
  dark: "bg-slate-900 text-white font-heading font-semibold hover:bg-slate-800",
  danger:
    "bg-[var(--admin-danger-confirm)] text-white font-heading font-semibold hover:brightness-95",
};

const sizes: Record<ButtonSize, string> = {
  sm: "h-10 px-4 text-sm",
  md: "min-h-[44px] px-[22px] py-3 text-base",
  lg: "min-h-[54px] px-7 text-lg",
};

const shapes = {
  pill: "rounded-action",
  rounded: "rounded-input",
} as const;

type CommonProps = {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: keyof typeof shapes;
  fullWidth?: boolean;
  loading?: boolean;
  leftIcon?: React.ReactNode;
  rightIcon?: React.ReactNode;
  className?: string;
  children: React.ReactNode;
};

type ButtonAsButton = CommonProps &
  Omit<React.ButtonHTMLAttributes<HTMLButtonElement>, keyof CommonProps> & { href?: undefined };
type ButtonAsLink = CommonProps &
  Omit<React.AnchorHTMLAttributes<HTMLAnchorElement>, keyof CommonProps> & { href: string };

export type ButtonProps = ButtonAsButton | ButtonAsLink;

export function Button(props: ButtonProps) {
  const {
    variant = "primary",
    size = "md",
    shape = "pill",
    fullWidth,
    loading,
    leftIcon,
    rightIcon,
    className,
    children,
    ...rest
  } = props;

  const classes = cn(
    base,
    "aivo-control",
    variants[variant],
    sizes[size],
    shapes[shape],
    fullWidth && "w-full",
    className,
  );

  const inner = (
    <>
      {loading ? <Loader2 className="size-[18px] animate-spin" aria-hidden /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </>
  );

  if ("href" in props && props.href !== undefined) {
    const { href, ...anchorRest } = rest as React.AnchorHTMLAttributes<HTMLAnchorElement> & {
      href: string;
    };
    return (
      <Link href={href} className={classes} {...anchorRest}>
        {inner}
      </Link>
    );
  }

  const { disabled, ...buttonRest } = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button className={classes} disabled={disabled || loading} aria-busy={loading} {...buttonRest}>
      {inner}
    </button>
  );
}
