import * as React from "react";
import { AlertTriangle, RotateCcw, WifiOff } from "lucide-react";
import { cn } from "@/lib/cn";
import { openHelp } from "@/lib/help";
import { Button } from "@/components/primitives/Button";

export interface ErrorStateProps {
  title?: string;
  body?: string;
  onRetry?: () => void;
  /** Override the default /help navigation, e.g. to route to a topic-specific help page. */
  onGetHelp?: () => void;
  retryLabel?: string;
  helpLabel?: string;
  /** fully-formatted reference line, e.g. t('common.states.errorRef', { ref }) */
  refText?: string;
  className?: string;
}

export function ErrorState({
  title = "Something went wrong",
  body = "We couldn’t load this right now. Your data is safe — please try again.",
  onRetry,
  onGetHelp,
  retryLabel = "Try again",
  helpLabel = "Get help",
  refText,
  className,
}: ErrorStateProps) {
  const handleGetHelp = onGetHelp ?? openHelp;
  return (
    <div
      role="alert"
      className={cn(
        "bg-card rounded-card border border-subtle shadow-card px-8 py-10 text-center",
        className,
      )}
    >
      <div className="mx-auto mb-3.5 grid size-16 place-items-center rounded-full bg-red-50">
        <AlertTriangle className="size-[30px] text-error" aria-hidden />
      </div>
      <h3 className="font-heading text-xl font-bold text-ink">{title}</h3>
      <p className="mx-auto mt-2 max-w-sm text-[15px] leading-relaxed text-muted">{body}</p>
      <div className="mt-5 flex justify-center gap-2.5">
        {onRetry && (
          <Button
            variant="dark"
            size="sm"
            onClick={onRetry}
            leftIcon={<RotateCcw className="size-4" aria-hidden />}
          >
            {retryLabel}
          </Button>
        )}
        <Button variant="ghost" size="sm" onClick={handleGetHelp}>
          {helpLabel}
        </Button>
      </div>
      {refText && <p className="mt-4 font-mono text-[11px] text-muted-faint">{refText}</p>}
    </div>
  );
}

export interface OfflineBannerProps {
  title?: string;
  body?: string;
  className?: string;
}

export function OfflineBanner({
  title = "You’re offline",
  body = "Changes will sync when you reconnect.",
  className,
}: OfflineBannerProps) {
  return (
    <div
      role="status"
      className={cn(
        "flex items-center gap-3 rounded-input border border-amber-200 bg-amber-50 px-4 py-3.5",
        className,
      )}
    >
      <WifiOff className="size-5 shrink-0 text-amber-700" aria-hidden />
      <div>
        <div className="text-[13.5px] font-extrabold text-amber-800">{title}</div>
        <div className="text-[12.5px] text-amber-700">{body}</div>
      </div>
    </div>
  );
}
