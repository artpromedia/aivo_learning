"use client";

import * as React from "react";
import { cn } from "@/lib/cn";

/**
 * Keep the fixed eligibility window in words without ticking once per second
 * in the UI. The existing readiness transition still announces availability to
 * screen readers via a polite live region (localized `readyAnnouncement`).
 */
export function ResendButton({
  seconds,
  onResend,
  disabled = false,
  renderCountdown,
  readyLabel,
  readyAnnouncement,
  className,
}: {
  /** Countdown length restarted on every resend. */
  seconds: number;
  onResend: () => void | Promise<void>;
  disabled?: boolean;
  /** Localized explanation of the full resend interval. */
  renderCountdown: (remaining: number) => React.ReactNode;
  /** Localized ready label, e.g. "Resend code". */
  readyLabel: React.ReactNode;
  /** Localized SR announcement, e.g. "You can resend the code now." */
  readyAnnouncement: string;
  className?: string;
}) {
  const [remaining, setRemaining] = React.useState(seconds);
  const [announced, setAnnounced] = React.useState(false);

  React.useEffect(() => {
    if (remaining <= 0) {
      setAnnounced(true);
      return;
    }
    const t = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(t);
  }, [remaining]);

  const ready = remaining <= 0;

  const handle = async () => {
    if (!ready || disabled) return;
    setAnnounced(false);
    setRemaining(seconds);
    await onResend();
  };

  return (
    <span className={cn("inline-flex flex-col items-center", className)}>
      <button
        type="button"
        onClick={handle}
        disabled={!ready || disabled}
        className={cn(
          "min-h-[44px] px-3 text-sm font-extrabold",
          ready && !disabled
            ? "text-primary hover:underline"
            : "cursor-default text-muted-faint",
        )}
      >
        {ready ? readyLabel : renderCountdown(seconds)}
      </button>
      <span aria-live="polite" className="sr-only">
        {announced ? readyAnnouncement : ""}
      </span>
    </span>
  );
}
