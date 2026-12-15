import * as React from "react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

const paddings = {
  none: "",
  sm: "p-4",
  md: "p-6",
  lg: "p-8",
} as const;

export interface CardProps extends RegisterProps, React.HTMLAttributes<HTMLDivElement> {
  padding?: keyof typeof paddings;
  /** stronger shadow for floating surfaces (dialogs) */
  elevated?: boolean;
  as?: React.ElementType;
}

export function Card({
  padding = "md",
  elevated = false,
  sizeRegister,
  as: Tag = "div",
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag
      data-aivo-card
      data-primitive="Card"
      data-primitive-register={sizeRegister}
      data-elevated={elevated}
      className={cn(styles.primitive, styles.card, paddings[padding], className)}
      {...rest}
    >
      {children}
    </Tag>
  );
}
