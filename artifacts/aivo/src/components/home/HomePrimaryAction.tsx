"use client";

import * as React from "react";
import Link from "next/link";
import { cn } from "@/lib/cn";

const primaryClass =
  "action-primary inline-flex min-h-12 w-full items-center justify-center rounded-action px-5 text-sm font-extrabold text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ink focus-visible:ring-offset-2 min-[480px]:w-auto";

export function HomePrimaryAction({
  href,
  onClick,
  disabled = false,
  loading = false,
  className,
  ariaDescribedBy,
  children,
}: {
  href?: string;
  onClick?: () => void;
  disabled?: boolean;
  loading?: boolean;
  className?: string;
  ariaDescribedBy?: string;
  children: React.ReactNode;
}) {
  const classes = cn(primaryClass, className);
  if (href && !disabled) {
    return (
      <Link
        href={href}
        onClick={onClick}
        aria-describedby={ariaDescribedBy}
        data-primary-action
        className={classes}
      >
        {children}
      </Link>
    );
  }
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      aria-busy={loading || undefined}
      aria-describedby={ariaDescribedBy}
      data-primary-action
      className={classes}
    >
      {children}
    </button>
  );
}

export function HomeSecondaryActions({
  children,
  className,
}: {
  children: React.ReactNode;
  className?: string;
}) {
  return <div className={cn("flex flex-wrap items-center gap-2", className)}>{children}</div>;
}
