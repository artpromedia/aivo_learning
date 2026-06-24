"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Users } from "lucide-react";
import { useCaregiverScope } from "./CaregiverScope";

/**
 * Drop-down (or list, on smaller breakpoints) of learners the caregiver
 * was invited to. Hidden when there is exactly one learner.
 */
export function LearnerSwitcher() {
  const t = useTranslations("caregiver.learnersPicker");
  const { learners, activeLearnerId, setActiveLearnerId } = useCaregiverScope();
  if (learners.length <= 1) return null;
  return (
    <label className="mb-4 flex items-center gap-3 rounded-[14px] border border-default bg-card px-4 py-3">
      <Users className="size-[16px] text-muted" aria-hidden />
      <span className="text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">{t("title")}</span>
      <select
        className="ml-auto rounded-[10px] border border-default bg-surface px-3 py-1.5 text-[13.5px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        value={activeLearnerId ?? ""}
        onChange={(e) => setActiveLearnerId(e.target.value)}
        aria-label={t("title")}
      >
        {learners.map((l) => (
          <option key={l.learnerId} value={l.learnerId}>
            {l.learnerId.slice(0, 8)}…
          </option>
        ))}
      </select>
    </label>
  );
}
