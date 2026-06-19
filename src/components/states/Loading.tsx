import * as React from "react";
import { cn } from "@/lib/cn";

/** Token-driven ring spinner (StateKit panel 01). */
export function Spinner({ className }: { className?: string }) {
  return (
    <span
      className={cn(
        "inline-block size-10 rounded-full border-4 border-primary/20 border-t-primary animate-spin",
        className,
      )}
      aria-hidden
    />
  );
}

export interface LoadingProps {
  /** translated label, e.g. t('common.states.loadingDashboard') */
  label?: string;
  /** render inside a card surface */
  card?: boolean;
  className?: string;
}

export function Loading({ label = "Loading…", card = true, className }: LoadingProps) {
  const body = (
    <div className={cn("flex flex-col items-center gap-3.5", className)} role="status">
      <Spinner />
      <p className="text-sm font-bold text-muted">{label}</p>
    </div>
  );
  if (!card) return body;
  return (
    <div className="bg-card rounded-card border border-subtle shadow-card p-8">{body}</div>
  );
}
