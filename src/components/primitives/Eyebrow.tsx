import * as React from "react";
import { cn } from "@/lib/cn";

/** Uppercase, letter-spaced label above a heading (the `.aivo-eyebrow` pattern). */
export function Eyebrow({
  className,
  children,
  ...rest
}: React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      className={cn(
        "font-body font-bold text-sm uppercase tracking-[0.12em] text-primary",
        className,
      )}
      {...rest}
    >
      {children}
    </p>
  );
}
