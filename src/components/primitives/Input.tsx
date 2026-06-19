import * as React from "react";
import { AlertCircle, Check } from "lucide-react";
import { cn } from "@/lib/cn";

export type FieldState = "default" | "error" | "success";

const stateStyles: Record<FieldState, string> = {
  default:
    "border-default bg-card focus-within:border-primary focus-within:ring-4 focus-within:ring-primary/15",
  error: "border-error bg-error/5 focus-within:ring-4 focus-within:ring-error/15",
  success: "border-success bg-card focus-within:ring-4 focus-within:ring-success/15",
};

export interface InputProps extends Omit<React.InputHTMLAttributes<HTMLInputElement>, "size"> {
  state?: FieldState;
  leftIcon?: React.ReactNode;
  /** trailing node; when omitted, a check/alert icon is shown for success/error */
  rightIcon?: React.ReactNode;
  containerClassName?: string;
}

export const Input = React.forwardRef<HTMLInputElement, InputProps>(function Input(
  { state = "default", leftIcon, rightIcon, containerClassName, className, ...rest },
  ref,
) {
  const autoIcon =
    rightIcon ??
    (state === "error" ? (
      <AlertCircle className="size-[18px] text-error" aria-hidden />
    ) : state === "success" ? (
      <Check className="size-[18px] text-success" aria-hidden />
    ) : null);

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 min-h-[48px] rounded-input border-[1.5px] px-3.5 transition-shadow",
        stateStyles[state],
        containerClassName,
      )}
    >
      {leftIcon && <span className="flex text-muted-faint">{leftIcon}</span>}
      <input
        ref={ref}
        aria-invalid={state === "error" || undefined}
        className={cn(
          "flex-1 bg-transparent border-none outline-none text-[15px] text-ink",
          "placeholder:text-muted-faint",
          className,
        )}
        {...rest}
      />
      {autoIcon}
    </div>
  );
});

export function Label({
  className,
  children,
  ...rest
}: React.LabelHTMLAttributes<HTMLLabelElement>) {
  return (
    <label
      className={cn("block text-[13px] font-extrabold text-slate-700 mb-2", className)}
      {...rest}
    >
      {children}
    </label>
  );
}
