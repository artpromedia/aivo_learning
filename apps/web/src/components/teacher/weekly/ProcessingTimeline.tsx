"use client";

/**
 * D03 — durable operation truth for a document plan that is still
 * extracting. The stage is SERVER state (the plan row's own status; the
 * parser-completion bridge converges it), so closing the tab is safe and
 * returning shows this exact stage. Progress announces at stage changes
 * only (aria-live polite), never on a tick. While a plan is processing the
 * list re-polls on an interval — the durable state, not this client,
 * decides when it becomes ready or asks for a correction (B06).
 */
import * as React from "react";
import { useTranslations } from "next-intl";

export function ProcessingTimeline({ documentAttached }: { documentAttached: boolean }) {
  const t = useTranslations("teacher.weekly.processing");
  return (
    <div
      role="status"
      aria-live="polite"
      className="mt-2 rounded-input border border-sky-200 bg-sky-50 p-3"
    >
      <p className="text-[12px] font-bold text-sky-900">◐ {t("extracting")}</p>
      <p className="mt-0.5 text-[12px] leading-4 text-sky-800">
        {documentAttached ? t("safeToLeave") : t("preparing")}
      </p>
    </div>
  );
}

/**
 * Re-poll hook: while any plan is processing, reload the list every few
 * seconds so the parser bridge's server-side convergence shows up without
 * a manual refresh. Cleans up on unmount and stops when nothing is
 * processing.
 */
export function useProcessingRefresh(processingCount: number, reload: () => void): void {
  React.useEffect(() => {
    if (processingCount === 0) return;
    const timer = setInterval(reload, 5000);
    return () => clearInterval(timer);
  }, [processingCount, reload]);
}
