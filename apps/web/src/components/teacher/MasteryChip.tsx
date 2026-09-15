"use client";

import { useTranslations } from "next-intl";
import { cn } from "@/lib/cn";
import { masteryColor } from "@/lib/grade";
import type { MasteryEvidence } from "@/lib/contracts/types";

/**
 * A mastery figure with what it rests on (design pack D03, F09).
 *
 * The roster used to print `{r.masteryPct}%` from a non-nullable number that
 * the service filled with **0** for a learner nobody had assessed — so a
 * child with no evidence rendered in red at "0%", beside a real 0% score,
 * with no way to tell them apart. D03: "Missing evidence is never a deficit";
 * `null` renders a NEUTRAL dashed chip and no percentage bar.
 *
 *   measured               38% · needs support   (14 observations)
 *   stale                  64% · stale — 21 days old
 *   insufficient_evidence  Insufficient evidence  (dashed, neutral)
 */
export function MasteryChip({
  mastery,
  pct,
  className,
}: {
  mastery?: MasteryEvidence;
  /** Fallback when the caller only has the legacy percentage. */
  pct?: number | null;
  className?: string;
}) {
  const t = useTranslations("teacher.mastery");
  const value = mastery ? mastery.value : (pct ?? null);
  const status = mastery?.status ?? (value === null ? "insufficient_evidence" : "measured");

  if (value === null) {
    return (
      <span
        className={cn(
          // Dashed + neutral: this is an absence of data, not a low score.
          "inline-flex shrink-0 items-center rounded-pill border border-dashed border-default px-2.5 py-1 text-[11.5px] font-extrabold text-muted",
          className,
        )}
      >
        {t("insufficientEvidence")}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 flex-col", className)}>
      <span className="text-[13.5px] font-extrabold" style={{ color: masteryColor(value) }}>
        {t("pct", { pct: value })}
        {status === "stale" && (
          <span className="ml-1 font-bold text-muted">
            {mastery?.ageDays != null
              ? t("staleAge", { days: mastery.ageDays })
              : t("staleUnknownAge")}
          </span>
        )}
      </span>
      {mastery && mastery.observationCount > 0 && (
        <span className="text-[11px] text-muted-faint">
          {t("observations", { count: mastery.observationCount })}
        </span>
      )}
    </span>
  );
}

/**
 * The percentage bar — rendered ONLY for a real measurement. With a null
 * value there is no width to draw, and a zero-width bar reads as "0%".
 */
export function MasteryBar({ mastery, pct }: { mastery?: MasteryEvidence; pct?: number | null }) {
  const t = useTranslations("teacher.mastery");
  const value = mastery ? mastery.value : (pct ?? null);
  if (value === null) {
    return <p className="text-[12.5px] font-bold text-muted">{t("noBar")}</p>;
  }
  return (
    <div
      className="h-[9px] overflow-hidden rounded-full bg-[#F1ECE2]"
      role="img"
      aria-label={t("pct", { pct: value })}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${value}%`, background: masteryColor(value) }}
      />
    </div>
  );
}

/**
 * D03's two attention lists, kept separate: "Measured difficulty and missing
 * evidence are different lists — never merged." A learner with no
 * observations needs a first assessment, not an intervention.
 */
export function AttentionReason({
  attention,
}: {
  attention?: "measured_difficulty" | "needs_first_evidence" | null;
}) {
  const t = useTranslations("teacher.mastery");
  if (!attention) return null;
  return (
    <span
      className={cn(
        "inline-flex shrink-0 items-center rounded-pill px-2.5 py-1 text-[11px] font-extrabold",
        attention === "measured_difficulty"
          ? "bg-amber-50 text-amber-700"
          : "bg-sky-50 text-sky-700",
      )}
    >
      {t(attention === "measured_difficulty" ? "measuredDifficulty" : "needsFirstEvidence")}
    </span>
  );
}
