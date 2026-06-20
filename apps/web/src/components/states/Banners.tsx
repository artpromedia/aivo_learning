import * as React from "react";
import { Check, Clock, CreditCard } from "lucide-react";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";

/** Green confirmation banner — "Saved — your changes are live." (StateKit 07). */
export function SavedBanner({ children, className }: { children: React.ReactNode; className?: string }) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-3 rounded-input border border-emerald-200 bg-emerald-50 px-4 py-3.5",
        className,
      )}
    >
      <Check className="size-5 shrink-0 text-emerald-600" aria-hidden strokeWidth={2.4} />
      <span className="text-[13.5px] font-extrabold text-emerald-700">{children}</span>
    </div>
  );
}

export interface PaymentFailedProps {
  title?: string;
  cardLabel?: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  className?: string;
}

/** Billing edge — payment-failed card (StateKit panel 06). */
export function PaymentFailed({
  title = "Payment failed",
  cardLabel,
  body,
  actionLabel = "Update payment method",
  onAction,
  className,
}: PaymentFailedProps) {
  return (
    <div className={cn("bg-card rounded-card border border-subtle shadow-card p-6", className)} role="alert">
      <div className="mb-3 flex items-center gap-3">
        <span className="grid size-[42px] shrink-0 place-items-center rounded-xl bg-red-50">
          <CreditCard className="size-5 text-error" aria-hidden />
        </span>
        <div>
          <div className="text-[15px] font-extrabold text-ink">{title}</div>
          {cardLabel && <div className="text-[13px] text-muted">{cardLabel}</div>}
        </div>
      </div>
      {body && <p className="mb-3.5 text-[13.5px] leading-relaxed text-muted">{body}</p>}
      <Button variant="primary" shape="rounded" fullWidth onClick={onAction}>
        {actionLabel}
      </Button>
    </div>
  );
}

export interface SessionExpiredProps {
  title?: string;
  body?: string;
  actionLabel?: string;
  onAction?: () => void;
  actionHref?: string;
  className?: string;
}

/** Session/auth edge — timeout card (StateKit panel 06, dark). */
export function SessionExpired({
  title = "Your session timed out",
  body = "For your family’s security, please sign in again.",
  actionLabel = "Sign back in",
  onAction,
  actionHref,
  className,
}: SessionExpiredProps) {
  const btnClass =
    "inline-flex min-h-[44px] items-center justify-center rounded-pill bg-white px-6 font-heading font-semibold text-primary " +
    "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-white focus-visible:ring-offset-2 focus-visible:ring-offset-slate-900";

  return (
    <div
      role="alert"
      className={cn("rounded-card bg-slate-900 px-7 py-8 text-center shadow-card", className)}
    >
      <div className="mx-auto mb-3.5 grid size-14 place-items-center rounded-full bg-primary/20">
        <Clock className="size-[26px] text-primary-light" aria-hidden />
      </div>
      <h4 className="font-heading text-[19px] font-bold text-white">{title}</h4>
      <p className="mx-auto mt-1.5 max-w-xs text-sm leading-relaxed text-white/70">{body}</p>
      <div className="mt-4 flex justify-center">
        {actionHref ? (
          <a href={actionHref} className={btnClass}>
            {actionLabel}
          </a>
        ) : (
          <button type="button" onClick={onAction} className={btnClass}>
            {actionLabel}
          </button>
        )}
      </div>
    </div>
  );
}
