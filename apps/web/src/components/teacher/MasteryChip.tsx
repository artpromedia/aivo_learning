"use client";

import { useTranslations } from "next-intl";
import { useTeacherCount } from "@/components/teacher/useTeacherCount";
import { cn } from "@/lib/cn";
import { TeacherChip, teacherMasteryTone } from "./ui/TeacherPage";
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
  mastery?: Omit<MasteryEvidence, "status" | "observationCount"> & {
    status?: MasteryEvidence["status"];
    observationCount?: number | null;
  };
  /** Fallback when the caller only has the legacy percentage. */
  pct?: number | null;
  className?: string;
}) {
  const count = useTeacherCount();
  const t = useTranslations("teacher.mastery");
  const value = mastery ? mastery.value : (pct ?? null);
  const status = mastery?.status ?? (value === null ? "insufficient_evidence" : "measured");

  if (value === null) {
    return (
      <span
        className={cn(
          // Dashed + neutral: this is an absence of data, not a low score.
          "inline-flex shrink-0 items-center rounded-sm border border-dashed border-default px-2.5 py-1 text-xs font-bold text-ink-2",
          className,
        )}
      >
        {t("insufficientEvidence")}
      </span>
    );
  }

  return (
    <span className={cn("inline-flex min-w-0 flex-col", className)}>
      <span className={cn("text-sm font-bold", teacherMasteryTone(value))}>
        {t("pct", { pct: value })}
        {status === "stale" && (
          <span className="ml-1 font-bold text-ink-2">
            {mastery?.ageDays != null
              ? t("staleAge", { days: mastery.ageDays })
              : t("staleUnknownAge")}
          </span>
        )}
      </span>
      {mastery && (
        <span className="text-xs text-ink-2">
          {mastery.observationCount == null
            ? count("observations")
            : t("observations", { count: mastery.observationCount })}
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
    return <p className="text-xs font-bold text-ink-2">{t("noBar")}</p>;
  }
  return (
    <div
      className="h-[9px] overflow-hidden rounded-full bg-surface"
      role="img"
      aria-label={t("pct", { pct: value })}
    >
      <div
        className="h-full rounded-full"
        style={{ width: `${value}%`, background: "var(--action-bg)" }}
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
    <TeacherChip tone={attention === "measured_difficulty" ? "attention" : "info"}>
      {t(attention === "measured_difficulty" ? "measuredDifficulty" : "needsFirstEvidence")}
    </TeacherChip>
  );
}
