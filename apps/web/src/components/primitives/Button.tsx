import * as React from "react";
import Link from "next/link";
import { Loader2 } from "lucide-react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

export type ButtonVariant = "primary" | "secondary" | "ghost" | "outline" | "dark" | "danger";
export type ButtonSize = "sm" | "md" | "lg";

type CommonProps = RegisterProps & {
  variant?: ButtonVariant;
  size?: ButtonSize;
  shape?: "rounded" | "pill";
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
    sizeRegister,
    fullWidth,
    loading,
    leftIcon,
    rightIcon,
    className,
    children,
    ...rest
  } = props;

  const classes = cn(
    styles.primitive,
    styles.control,
    styles.button,
    "aivo-control",
    variant === "danger" && "bg-[var(--admin-danger-confirm)] text-white",
    fullWidth && "w-full",
    className,
  );

  const treatment = {
    "data-primitive": "Button",
    "data-primitive-register": sizeRegister,
    "data-size": size,
    "data-shape": shape,
    "data-variant": variant,
    "aria-busy": loading,
    className: classes,
  };

  const inner = (
    <>
      {loading ? <Loader2 className="size-[18px]" aria-hidden /> : leftIcon}
      <span>{children}</span>
      {!loading && rightIcon}
    </>
  );

  if ("href" in props && props.href !== undefined) {
    const { href, ...anchorRest } = rest as React.AnchorHTMLAttributes<HTMLAnchorElement> & {
      href: string;
    };
    return (
      <Link href={href} {...treatment} {...anchorRest}>
        {inner}
      </Link>
    );
  }

  const { disabled, ...buttonRest } = rest as React.ButtonHTMLAttributes<HTMLButtonElement>;
  return (
    <button {...treatment} disabled={disabled || loading} {...buttonRest}>
      {inner}
    </button>
  );
}
