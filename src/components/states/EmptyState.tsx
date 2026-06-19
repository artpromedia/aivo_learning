import * as React from "react";
import { cn } from "@/lib/cn";

export interface EmptyStateProps {
  title: string;
  body?: string;
  /** primary illustration for the feature variant; defaults to the Cloud Coach mascot */
  illustration?: "coach" | React.ReactNode;
  /** circular icon for the compact variant */
  icon?: React.ReactNode;
  action?: React.ReactNode;
  variant?: "feature" | "compact";
  className?: string;
}

export function EmptyState({
  title,
  body,
  illustration = "coach",
  icon,
  action,
  variant = "feature",
  className,
}: EmptyStateProps) {
  if (variant === "compact") {
    return (
      <div
        className={cn(
          "bg-card rounded-card border border-subtle shadow-card px-7 py-9 text-center",
          className,
        )}
      >
        {icon && (
          <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-slate-100 text-muted-faint">
            {icon}
          </div>
        )}
        <h4 className="font-heading text-lg font-bold text-ink">{title}</h4>
        {body && <p className="mt-1.5 text-sm leading-relaxed text-muted">{body}</p>}
        {action && <div className="mt-4 flex justify-center">{action}</div>}
      </div>
    );
  }

  return (
    <div
      className={cn(
        "bg-card rounded-card border border-subtle shadow-card px-8 py-11 text-center",
        className,
      )}
    >
      {illustration === "coach" ? (
        <img
          src="/assets/cloud-coach.png"
          alt=""
          className="mx-auto mb-1.5 h-[120px] w-auto"
          aria-hidden
        />
      ) : (
        <div className="mb-2 flex justify-center">{illustration}</div>
      )}
      <h3 className="font-heading text-[22px] font-bold text-ink">{title}</h3>
      {body && <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>}
      {action && <div className="mt-5 flex justify-center">{action}</div>}
    </div>
  );
}
