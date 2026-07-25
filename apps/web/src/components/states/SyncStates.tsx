"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { AlertTriangle, CloudUpload, History, RefreshCw, TimerReset } from "lucide-react";
import type { StateId } from "@aivo/state-contract";
import { cn } from "@/lib/cn";

/**
 * The freshness and queueing states from the taxonomy (04). Each one exists
 * because the alternative is a lie: showing hours-old numbers as if they were
 * live, or accepting a write while offline and never telling the user it has
 * not left the device.
 *
 * Every component here takes localized copy through next-intl keys and pairs
 * colour with an icon and words, so none of them depends on colour alone.
 */

const chip =
  "inline-flex items-center gap-1.5 rounded-pill border px-2.5 py-1 text-[12px] font-extrabold";

/**
 * `stale` — the data on screen is cached and the refresh failed. The user is
 * told how old it is and offered a manual refresh; we do NOT silently show old
 * numbers as current.
 */
export function StaleChip({
  updatedAt,
  onRefresh,
  className,
}: {
  updatedAt: Date | string | number;
  onRefresh?: () => void;
  className?: string;
}) {
  const t = useTranslations("states.stale");
  const when = React.useMemo(() => relativeMinutes(updatedAt), [updatedAt]);

  return (
    <span
      className={cn(chip, "border-amber-200 bg-amber-50 text-amber-800", className)}
      role="status"
      aria-live="polite"
      data-state-id={"stale" satisfies StateId}
    >
      <History className="size-3.5" aria-hidden />
      {t("updatedAgo", { minutes: when })}
      {onRefresh ? (
        <button
          type="button"
          onClick={onRefresh}
          className="ms-1 underline underline-offset-2 hover:no-underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          {t("refresh")}
        </button>
      ) : null}
    </span>
  );
}

/**
 * `retry.pending` — an automatic retry is scheduled. The countdown is real:
 * it ticks toward the moment the retry actually fires, and "Retry now" fires
 * it immediately rather than pretending.
 */
export function RetryPending({
  seconds,
  onRetryNow,
  className,
}: {
  seconds: number;
  onRetryNow: () => void;
  className?: string;
}) {
  const t = useTranslations("states.retryPending");
  const remaining = useCountdown(seconds);

  return (
    <div
      className={cn(
        "flex flex-wrap items-center gap-3 rounded-input border border-amber-200 bg-amber-50 px-4 py-3",
        className,
      )}
      role="status"
      aria-live="polite"
      data-state-id={"retry.pending" satisfies StateId}
    >
      <TimerReset className="size-[18px] shrink-0 text-amber-700" aria-hidden />
      <span className="text-[13.5px] font-bold text-amber-900">
        {remaining > 0 ? t("in", { seconds: remaining }) : t("now")}
      </span>
      <button
        type="button"
        onClick={onRetryNow}
        className="ms-auto inline-flex items-center gap-1.5 rounded-pill border border-amber-300 bg-card px-3 py-1.5 text-[12.5px] font-extrabold text-amber-900 hover:bg-amber-100 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
      >
        <RefreshCw className="size-3.5" aria-hidden />
        {t("retryNow")}
      </button>
    </div>
  );
}

/**
 * `sync.pending` — a write is queued locally because the device is offline.
 * The row carries this badge so the user knows the change is real but not yet
 * saved to the server; nothing claims success until a 2xx comes back.
 */
export function SyncPendingBadge({ className }: { className?: string }) {
  const t = useTranslations("states.syncPending");
  return (
    <span
      className={cn(chip, "border-sky-200 bg-sky-50 text-sky-800", className)}
      role="status"
      data-state-id={"sync.pending" satisfies StateId}
    >
      <CloudUpload className="size-3.5" aria-hidden />
      {t("willSync")}
    </span>
  );
}

/**
 * `rate.limited` — a 429 with a Retry-After. The action is disabled WITH a
 * visible reason and a countdown, and re-enables itself when the window
 * expires. A disabled control never appears without an explanation.
 */
export function RateLimited({
  seconds,
  onExpire,
  className,
}: {
  seconds: number;
  onExpire?: () => void;
  className?: string;
}) {
  const t = useTranslations("states.rateLimited");
  const remaining = useCountdown(seconds, onExpire);

  return (
    <div
      className={cn(
        "flex items-center gap-2.5 rounded-input border border-slate-200 bg-surface px-3.5 py-2.5",
        className,
      )}
      role="status"
      aria-live="polite"
      data-state-id={"rate.limited" satisfies StateId}
    >
      <TimerReset className="size-4 shrink-0 text-muted" aria-hidden />
      <span className="text-[13px] font-bold text-muted-strong">
        {t("tryAgainIn", { time: formatClock(remaining) })}
      </span>
    </div>
  );
}

/**
 * `partial.success` — a batch where some items failed. Each item's real
 * outcome is listed, and the retry acts on the failed subset only, never on
 * the whole batch again.
 */
export function PartialSuccess({
  succeeded,
  failed,
  onRetryFailed,
  className,
}: {
  succeeded: { id: string; label: string }[];
  failed: { id: string; label: string; reason?: string }[];
  onRetryFailed?: () => void;
  className?: string;
}) {
  const t = useTranslations("states.partialSuccess");
  return (
    <div
      className={cn("rounded-card border border-amber-200 bg-card p-4", className)}
      role="alert"
      data-state-id={"partial.success" satisfies StateId}
    >
      <div className="mb-2 flex items-center gap-2">
        <AlertTriangle className="size-[18px] text-amber-600" aria-hidden />
        <span className="text-[14px] font-extrabold text-ink">
          {t("summary", { succeeded: succeeded.length, failed: failed.length })}
        </span>
      </div>
      <ul className="space-y-1 text-[13px]">
        {succeeded.map((item) => (
          <li key={item.id} className="flex items-center gap-2 text-emerald-700">
            <span aria-hidden>✓</span>
            <span className="text-ink">{item.label}</span>
            <span className="sr-only">{t("itemSucceeded")}</span>
          </li>
        ))}
        {failed.map((item) => (
          <li key={item.id} className="flex items-center gap-2 text-rose-700">
            <span aria-hidden>✗</span>
            <span className="text-ink">{item.label}</span>
            {item.reason ? <span className="text-muted">· {item.reason}</span> : null}
            <span className="sr-only">{t("itemFailed")}</span>
          </li>
        ))}
      </ul>
      {onRetryFailed && failed.length > 0 ? (
        <button
          type="button"
          onClick={onRetryFailed}
          className="mt-3 inline-flex items-center gap-1.5 rounded-pill border border-default bg-card px-3.5 py-2 text-[12.5px] font-extrabold text-ink hover:bg-surface focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        >
          <RefreshCw className="size-3.5" aria-hidden />
          {t("retryFailed", { count: failed.length })}
        </button>
      ) : null}
    </div>
  );
}

// ── helpers ────────────────────────────────────────────────────────────────

function useCountdown(seconds: number, onExpire?: () => void) {
  const [remaining, setRemaining] = React.useState(seconds);

  React.useEffect(() => setRemaining(seconds), [seconds]);

  React.useEffect(() => {
    if (remaining <= 0) {
      onExpire?.();
      return;
    }
    const timer = setTimeout(() => setRemaining((r) => r - 1), 1000);
    return () => clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [remaining]);

  return remaining;
}

function relativeMinutes(at: Date | string | number): number {
  const then = at instanceof Date ? at.getTime() : new Date(at).getTime();
  if (!Number.isFinite(then)) return 0;
  return Math.max(0, Math.round((Date.now() - then) / 60000));
}

function formatClock(totalSeconds: number): string {
  const safe = Math.max(0, totalSeconds);
  const minutes = Math.floor(safe / 60);
  const seconds = safe % 60;
  return `${minutes}:${String(seconds).padStart(2, "0")}`;
}
