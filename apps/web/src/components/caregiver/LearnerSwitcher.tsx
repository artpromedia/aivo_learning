"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { Users } from "lucide-react";
import { useCaregiverScope } from "./CaregiverScope";

/**
 * Picker for the learners a caregiver was invited to. Hidden when there is
 * exactly one learner.
 *
 * Options show the child's NAME. They used to show `learnerId.slice(0, 8)…` —
 * a grandparent choosing between "a1b2c3d4…" and "e5f6g7h8…" is not choosing
 * between grandchildren. When a name has not resolved (the profile read is
 * still in flight, or the grant does not authorize it) the option says so in
 * words alongside the relationship, and the value still selects correctly.
 */
export function LearnerSwitcher({ onSelect }: { onSelect?: (learnerId: string) => void }) {
  const t = useTranslations("caregiver.learnersPicker");
  const { learners, activeLearnerId, setActiveLearnerId, nameFor } = useCaregiverScope();
  if (learners.length <= 1) return null;
  return (
    <label className="mb-4 flex items-center gap-3 rounded-[14px] border border-default bg-card px-4 py-3">
      <Users className="size-[16px] text-muted" aria-hidden />
      <span className="text-[12.5px] font-extrabold uppercase tracking-[0.08em] text-muted">{t("title")}</span>
      <select
        className="ms-auto rounded-[10px] border border-default bg-surface px-3 py-1.5 text-[13.5px] font-semibold text-ink focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary"
        value={activeLearnerId ?? ""}
        onChange={(e) => (onSelect ? onSelect(e.target.value) : setActiveLearnerId(e.target.value))}
        aria-label={t("title")}
      >
        {learners.map((l) => (
          <option key={l.learnerId} value={l.learnerId}>
            {nameFor(l.learnerId) ?? t("nameUnavailable")}
          </option>
        ))}
      </select>
    </label>
  );
}
