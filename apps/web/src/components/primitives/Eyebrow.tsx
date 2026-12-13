import * as React from "react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

/** A short label above a heading. Preserve the source script and case. */
export function Eyebrow({
  sizeRegister,
  className,
  children,
  ...rest
}: RegisterProps & React.HTMLAttributes<HTMLParagraphElement>) {
  return (
    <p
      data-primitive="Eyebrow"
      data-primitive-register={sizeRegister}
      className={cn(styles.primitive, styles.eyebrow, className)}
      {...rest}
    >
      {children}
    </p>
  );
}
