"use client";

/**
 * FX02 hub level chip: "Level {deliveryBand}" in the shared learner
 * vocabulary plus a small "your path" meter (skillsMastered / (skillsMastered
 * + skillsToGrade)). caughtUp shows "Caught up!". Learner copy never says
 * "below grade". Data comes from BX04 GET /api/engagement/learners/:id/levels.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import { LevelLabel } from "@aivo/learner-ui";
import type { TutorLevel } from "@/lib/api";
import { useLevelCopy } from "@/lib/levels/useLevelCopy";

export function pathPct(level: Pick<TutorLevel, "skillsMastered" | "skillsToGrade" | "caughtUp">): number | null {
  if (level.caughtUp) return 100;
  if (typeof level.skillsToGrade !== "number") return null;
  const total = level.skillsMastered + level.skillsToGrade;
  return total > 0 ? Math.round((level.skillsMastered / total) * 100) : null;
}

export function LevelChip({ level }: { level: TutorLevel }) {
  const t = useTranslations("learner.progress");
  const copy = useLevelCopy("learner")({ deliveryBand: level.deliveryBand, gradeBand: level.gradeBand });
  const pct = pathPct(level);
  const state = level.caughtUp ? "caughtUp" : level.deliveryBand ? "level" : "finding";
  return (
    <span className="mt-1 flex flex-wrap items-center gap-2" data-testid={`level-chip-${level.tutorSlug}`} data-state={state}>
      <LevelLabel label={copy.label} caughtUp={level.caughtUp} compact />
      {level.caughtUp ? (
        <span className="text-[11px] font-extrabold text-emerald-700">{t("caughtUp")}</span>
      ) : pct !== null ? (
        <span className="flex items-center gap-1.5" aria-label={t("pathMeterAria", { pct })} role="img">
          <span className="h-[6px] w-16 overflow-hidden rounded-full bg-[#F1ECE2]" aria-hidden>
            <span className="block h-full rounded-full bg-primary" style={{ width: `${pct}%` }} />
          </span>
          <span className="text-[11px] font-bold text-muted" aria-hidden>{t("yourPath")}</span>
        </span>
      ) : null}
    </span>
  );
}
