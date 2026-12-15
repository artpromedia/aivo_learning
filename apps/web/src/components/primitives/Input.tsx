import * as React from "react";
import { AlertCircle, Check } from "lucide-react";
import { cn } from "@/lib/cn";
import styles from "./Primitives.module.css";
import type { RegisterProps } from "./sizeRegister";

export type FieldState = "default" | "error" | "success";

export interface InputProps
  extends RegisterProps,
    Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  state?: FieldState;
  leftIcon?: React.ReactNode;
  /** trailing node; when omitted, a check/alert icon is shown for success/error */
  rightIcon?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { state = "default", leftIcon, rightIcon, sizeRegister, containerClassName, className, ...rest },
  ref,
) {
  const autoIcon =
    rightIcon ??
    (state === "error" ? (
      <AlertCircle className="size-[18px]" aria-hidden />
    ) : state === "success" ? (
      <Check className="size-[18px]" aria-hidden />
    ) : null);

  return (
    <div
      data-state={state}
      data-primitive-register={sizeRegister}
      className={cn(styles.field, containerClassName)}
    >
      {leftIcon && <span className="flex text-ink-2">{leftIcon}</span>}
      <input
        ref={ref}
        aria-invalid={state === "error" || undefined}
        data-primitive="Input"
        data-primitive-register={sizeRegister}
        className={cn(styles.primitive, styles.control, styles.input, className)}
        {...rest}
      />
      {autoIcon}
    </div>
  );
});

export function Label({
  sizeRegister,
  className,
  children,
  ...rest
}: RegisterProps & React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      data-primitive-register={sizeRegister}
      className={cn(styles.primitive, styles.label, className)}
      {...rest}
    >
      {children}
    </label>
  );
}
