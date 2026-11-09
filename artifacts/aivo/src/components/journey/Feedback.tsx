"use client";

/**
 * SavedToast (#12), SyncBanner (#22) and ReceiptCard (#21).
 *
 * The three surfaces that carry the journey's honesty promises about work in
 * flight:
 *
 *   • SavedToast — the resume promise. "Saved. Pick up anytime…" is the same
 *     sentence on every station, so a family learns once that leaving is safe.
 *   • SyncBanner — answers are on the device and retrying. It NEVER blocks
 *     reading (Station 1 state strip, Station 2 partial-sync state); it is a
 *     polite status region with a manual retry beside the automatic one.
 *   • ReceiptCard — the canonical copy of record. A receipt is only ever shown
 *     for a row the SERVER confirmed, which is why `receiptId` is required
 *     rather than optional: no id, no receipt.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { CheckCircle2, CloudUpload } from "lucide-react";
import { cn } from "@/lib/cn";

export function SavedToast({ onView, className }: { onView?: () => void; className?: string }) {
  const t = useTranslations("parent.journey.saved");
  return (
    <div
      role="status"
      className={cn(
        "inline-flex items-center gap-2.5 rounded-pill bg-journey-ink px-4 py-2.5 text-sm font-bold text-ink-inverse shadow-modal",
        className,
      )}
    >
      <CheckCircle2 className="size-4 shrink-0" aria-hidden />
      <span>{t("message")}</span>
      {onView ? (
        <button
          type="button"
          onClick={onView}
          className="font-extrabold underline underline-offset-2 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-light"
        >
          {t("view")}
        </button>
      ) : null}
    </div>
  );
}

export function SyncBanner({
  lastTriedLabel,
  onRetry,
  className,
}: {
  /** Localized "last tried 30 s ago" — omitted when unknown, never faked. */
  lastTriedLabel?: string | null;
  onRetry?: () => void;
  className?: string;
}) {
  const t = useTranslations("parent.journey.sync");
  return (
    <div
      role="status"
      className={cn(
        "flex flex-wrap items-start gap-3 rounded-2xl border border-journey-status-decision-border bg-journey-status-decision-bg p-4",
        className,
      )}
    >
      <CloudUpload className="mt-0.5 size-5 shrink-0 text-journey-status-decision-fg" aria-hidden />
      <div className="flex min-w-0 flex-1 flex-col gap-1">
        <p className="text-sm font-bold text-journey-status-decision-fg">{t("title")}</p>
        <p className="text-sm text-ink-2">{t("body")}</p>
        {lastTriedLabel ? <p className="text-xs text-muted">{lastTriedLabel}</p> : null}
      </div>
      {onRetry ? (
        <button
          type="button"
          onClick={onRetry}
          className="inline-flex min-h-[44px] items-center rounded-pill border border-journey-status-decision-border bg-card px-4 text-sm font-extrabold text-journey-status-decision-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary focus-visible:ring-offset-2"
        >
          {t("retry")}
        </button>
      ) : null}
    </div>
  );
}

export interface ReceiptCardProps {
  /** Server-issued receipt id (PA-…, TA-…). Required: no id, no receipt. */
  receiptId: string;
  /** Localized submission timestamp. */
  submittedAtLabel: string;
  title: string;
  /** Localized counts line, e.g. "33 answered, 4 not observed". */
  countsLabel?: string | null;
  children?: React.ReactNode;
  className?: string;
}

export function ReceiptCard({
  receiptId,
  submittedAtLabel,
  title,
  countsLabel,
  children,
  className,
}: ReceiptCardProps) {
  const t = useTranslations("parent.journey.receipt");
  return (
    <section
      role="status"
      className={cn(
        "rounded-card border border-journey-status-complete-border bg-journey-status-complete-bg p-6",
        className,
      )}
      data-receipt-id={receiptId}
    >
      <div className="flex items-start gap-3">
        <span className="grid size-9 shrink-0 place-items-center rounded-xl bg-card text-journey-status-complete-fg">
          <CheckCircle2 className="size-5" aria-hidden />
        </span>
        <div className="flex flex-col gap-1.5">
          <h3 className="font-display text-lg font-bold text-journey-status-complete-fg">{title}</h3>
          <p className="text-sm text-ink-2">
            {t("line", { receiptId, submittedAt: submittedAtLabel })}
            {countsLabel ? ` · ${countsLabel}` : ""}
          </p>
          {/* The canonical-copy statement: this is the record, not a draft. */}
          <p className="text-sm text-ink-2">{t("canonical")}</p>
          {children}
        </div>
      </div>
    </section>
  );
}
