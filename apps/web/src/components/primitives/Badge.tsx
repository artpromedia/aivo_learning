import * as React from "react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

export type BadgeTone = "neutral" | "primary" | "success" | "warning" | "error" | "info" | "teal";

export interface BadgeProps extends RegisterProps, React.HTMLAttributes<HTMLSpanElement> {
  tone?: BadgeTone;
  /** small leading dot */
  dot?: boolean;
  icon?: React.ReactNode;
}

export function Badge({
  tone = "neutral",
  dot,
  icon,
  sizeRegister,
  className,
  children,
  ...rest
}: BadgeProps) {
  return (
    <span
      data-primitive="Badge"
      data-primitive-register={sizeRegister}
      data-tone={tone}
      className={cn(styles.primitive, styles.badge, className)}
      {...rest}
    >
      {dot && <span className="size-1.5 rounded-full bg-current" aria-hidden />}
      {icon}
      {children}
    </span>
  );
}
