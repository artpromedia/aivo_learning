"use client";

/**
 * Customer-admin action primitives — inert-by-construction (redesign
 * Phase 10, mirroring the platform-admin Button contract behaviorally).
 *
 * A visible admin action MUST carry a real outcome. The discriminated
 * union makes a handler-less `type="button"` a COMPILE ERROR:
 *
 *   - { onClick }                     — a real client handler
 *   - { type: "submit" }              — submits a real enclosing form
 *   - { formAction }                  — a real server action
 *
 * Navigation is NEVER a <button> — use AdminButtonLink (href mandatory).
 * Warm customer tokens only; no platform plane classes.
 */
import Link from "next/link";
import type { MouseEventHandler, ReactNode } from "react";

type AdminButtonVariant = "primary" | "secondary" | "ghost" | "danger";

const VARIANT_CLASSES: Record<AdminButtonVariant, string> = {
  primary:
    "admin-primary-action bg-gradient-primary text-white shadow-purple hover:-translate-y-px active:translate-y-0",
  secondary:
    "border border-default bg-card text-ink hover:bg-surface-hover",
  ghost: "text-primary hover:bg-surface-hover",
  danger: "border border-red-200 bg-red-50 text-red-700 hover:bg-red-100",
};

const BASE_CLASSES =
  "inline-flex min-h-[44px] items-center justify-center gap-2 rounded-input px-4 text-sm font-semibold transition focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary disabled:pointer-events-none disabled:opacity-50";

interface AdminButtonCommonProps {
  children: ReactNode;
  variant?: AdminButtonVariant;
  disabled?: boolean;
  className?: string;
  "aria-label"?: string;
}

/**
 * The action contract. Exactly one legal shape must be provided; a
 * "button that does nothing" cannot be expressed.
 */
type AdminButtonActionProps =
  | { onClick: MouseEventHandler<HTMLButtonElement>; type?: "button"; formAction?: never }
  | { type: "submit"; onClick?: MouseEventHandler<HTMLButtonElement>; formAction?: never }
  | {
      formAction: string | ((formData: FormData) => void | Promise<void>);
      type?: "submit";
      onClick?: never;
    };

export type AdminButtonProps = AdminButtonCommonProps & AdminButtonActionProps;

export function AdminButton(props: AdminButtonProps) {
  const { children, variant = "secondary", disabled, className } = props;
  const type = props.type ?? ("formAction" in props && props.formAction ? "submit" : "button");
  return (
    <button
      type={type}
      onClick={"onClick" in props ? props.onClick : undefined}
      formAction={"formAction" in props ? props.formAction : undefined}
      disabled={disabled}
      aria-label={props["aria-label"]}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${className ?? ""}`}
    >
      {children}
    </button>
  );
}

export interface AdminButtonLinkProps extends AdminButtonCommonProps {
  /** MANDATORY — a navigation affordance that goes nowhere cannot be expressed. */
  href: string;
  prefetch?: boolean;
}

export function AdminButtonLink({
  children,
  href,
  variant = "secondary",
  className,
  prefetch,
  "aria-label": ariaLabel,
}: AdminButtonLinkProps) {
  return (
    <Link
      href={href}
      prefetch={prefetch}
      aria-label={ariaLabel}
      className={`${BASE_CLASSES} ${VARIANT_CLASSES[variant]} ${className ?? ""}`}
    >
      {children}
    </Link>
  );
}
