import * as React from "react";
import { cn } from "@/lib/cn";

const paddings = {
  none: "",
  sm: "p-4",
  md: "p-6",
  lg: "p-8",
} as const;

export interface CardProps extends React.HTMLAttributes<HTMLDivElement> {
  padding?: keyof typeof paddings;
  /** stronger shadow for floating surfaces (dialogs) */
  elevated?: boolean;
  as?: React.ElementType;
}

export function Card({
  padding = "md",
  elevated = false,
  as: Tag = "div",
  className,
  children,
  ...rest
}: CardProps) {
  return (
    <Tag data-aivo-card
      className={cn(
        "bg-card rounded-card border border-default",
        elevated ? "shadow-modal" : "",
        paddings[padding],
        className,
      )}
      {...rest}
    >
      {children}
    </Tag>
  );
}
