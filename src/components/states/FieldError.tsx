import * as React from "react";
import { AlertCircle } from "lucide-react";
import { cn } from "@/lib/cn";

export interface FieldErrorProps {
  children: React.ReactNode;
  id?: string;
  className?: string;
}

/** Inline validation message under a field (StateKit panel 05). */
export function FieldError({ children, id, className }: FieldErrorProps) {
  return (
    <p
      id={id}
      className={cn(
        "mt-1.5 flex items-center gap-1.5 text-[12.5px] font-bold text-red-600",
        className,
      )}
    >
      <AlertCircle className="size-3.5 shrink-0" aria-hidden />
      {children}
    </p>
  );
}

/** Positive inline confirmation under a valid field. */
export function FieldSuccess({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <p className={cn("mt-1.5 text-[12.5px] font-bold text-emerald-600", className)}>{children}</p>
  );
}

export interface FormErrorBannerProps {
  /** bold lead, e.g. "Couldn’t save changes." */
  title?: string;
  children?: React.ReactNode;
  className?: string;
}

/** Form-level error summary banner (StateKit panel 05, bottom). */
export function FormErrorBanner({ title, children, className }: FormErrorBannerProps) {
  return (
    <div
      role="alert"
      className={cn(
        "flex items-start gap-2.5 rounded-[14px] border border-red-200 bg-red-50 px-4 py-3.5",
        className,
      )}
    >
      <AlertCircle className="mt-0.5 size-[18px] shrink-0 text-red-600" aria-hidden />
      <div className="text-[13px] leading-relaxed text-red-700">
        {title && <b>{title} </b>}
        {children}
      </div>
    </div>
  );
}
