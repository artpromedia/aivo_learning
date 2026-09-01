import * as React from "react";
import { Lock } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";

export interface PermissionDeniedProps {
  title?: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  /** Stable id for the action (design/e2e-state-contracts doc 09). */
  actionTestId?: string;
  icon?: React.ReactNode;
  className?: string;
}

export function PermissionDenied({
  title = "This area is parent-only",
  body = "Billing and privacy controls are managed by the primary parent. Ask them to update your access if needed.",
  actionLabel,
  onAction,
  actionHref,
  actionTestId,
  icon,
  className,
}: PermissionDeniedProps) {
  return (
    <div
      role="alert"
      className={cn(
        "bg-card rounded-card border border-subtle shadow-card px-8 py-10 text-center",
        className,
      )}
    >
      <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-primary/10">
        {icon ?? <Lock className="size-[30px] text-primary" aria-hidden />}
      </div>
      <h3 className="font-heading text-xl font-bold text-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted-strong">{body}</p>
      {actionLabel && (
        <div className="mt-5 flex justify-center">
          {actionHref ? (
            <Button variant="secondary" size="sm" href={actionHref} data-testid={actionTestId}>
              {actionLabel}
            </Button>
          ) : (
            <Button variant="secondary" size="sm" onClick={onAction} data-testid={actionTestId}>
              {actionLabel}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

export interface NotFoundProps {
  title?: string;
  body?: string;
  actionLabel?: string;
  actionHref?: string;
  onAction?: () => void;
  className?: string;
}

export function NotFound({
  title = "Page not found",
  body = "This page may have moved. Let’s get you back on track.",
  actionLabel = "Go home",
  actionHref,
  onAction,
  className,
}: NotFoundProps) {
  return (
    <div
      className={cn(
        "bg-card rounded-card border border-subtle shadow-card px-7 py-9 text-center",
        className,
      )}
    >
      <div className="font-heading text-5xl font-bold leading-none text-primary">404</div>
      <h4 className="mt-2.5 font-heading text-lg font-bold text-ink">{title}</h4>
      <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-muted">{body}</p>
      <div className="mt-4 flex justify-center">
        {actionHref ? (
          <Button size="sm" href={actionHref}>
            {actionLabel}
          </Button>
        ) : (
          <Button size="sm" onClick={onAction}>
            {actionLabel}
          </Button>
        )}
      </div>
    </div>
  );
}
