"use client";

/**
 * D04 — the practice receipt: AIVO practice is done, and the source
 * submission stays a SEPARATE truth. Completing practice never claims the
 * assignment was turned in — when the school granted submission read the
 * real status shows, otherwise the receipt links out to check in the
 * provider.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { SourceStatusChip } from "@/components/classroom-sync/bits";

export function PracticeReceipt({
  provider,
  sourceStatus,
  alternateUrl,
}: {
  /** Human provider label ("Google Classroom"). */
  provider: string;
  /** Provider submission state when readable; null = no submission scope. */
  sourceStatus: string | null;
  alternateUrl: string | null;
}) {
  const t = useTranslations("learner.classwork");
  return (
    <div role="status" className="mt-4 rounded-card border border-emerald-200 bg-emerald-50 p-4">
      <p className="text-[14px] font-extrabold text-emerald-800">✓ {t("receiptTitle")}</p>
      <div className="mt-2 flex flex-wrap items-center gap-2">
        {sourceStatus ? (
          <SourceStatusChip status={sourceStatus} />
        ) : (
          <p className="text-[12.5px] font-bold text-emerald-900">{t("receiptTurnIn", { provider })}</p>
        )}
        {alternateUrl ? (
          <a
            href={alternateUrl}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex min-h-[44px] items-center rounded-input px-2 text-[12.5px] font-extrabold text-emerald-900 underline"
          >
            {t("checkInSource", { provider })} ↗
          </a>
        ) : null}
      </div>
    </div>
  );
}
