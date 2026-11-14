/**
 * One shared learner meta line (AIVO-DR-0021-C §05 / Prompt 3 defect 5):
 * ParentHome roster cards and the LearnerDetail header render the SAME
 * normalized segments, so `Age 0`, `Grade Grade 4`, and `undefined` artifacts
 * cannot reappear on one surface after being fixed on another.
 *
 * Rules: unknown age renders the localized "Age not provided" (never Age 0);
 * a learner whose placement the roster could not read at all
 * (`placementUnavailable`, GET /api/parent/learners) renders "Age and grade
 * not available right now" instead, because "not provided" would be a claim
 * about a record nobody could read;
 * the grade band is normalized (never double-prefixed) and resolved through
 * the catalog (mobile.components.learnerMeta.grade.*, D9: no hardcoded English
 * from the formatter); an unknown streak renders NO chip (a real 0-day streak
 * still renders). This line is ADULT-facing chrome (parent/caregiver roster);
 * the learner recognition surface never shows a streak (D6).
 *
 * `t` must be `useTranslations("mobile.components.learnerMeta")`.
 */
import { formatAge, formatGradeBand, formatStreak, type GradeBandLabel } from "@mobile/presentation";
import type { TFn } from "@mobile/i18n";

/** Resolve a grade-band key descriptor with the caller's translator. */
export function gradeBandText(t: TFn, grade: GradeBandLabel): string {
  switch (grade.key) {
    case "asIs":
      return grade.text; // server-provided human label, rendered as sent
    case "range":
      return t("grade.range", grade.params);
    case "single":
      return t("grade.single", grade.params);
    default:
      return t(`grade.${grade.key}`);
  }
}

export function learnerMetaLine(
  t: TFn,
  l: { age?: number | null; gradeBand?: string | null; streakDays?: number | null; placementUnavailable?: boolean },
  opts: { streakReadFailed?: boolean } = {},
): string {
  const parts: string[] = [];
  if (l.placementUnavailable) {
    // `age` and `gradeBand` are placeholders here, never facts.
    parts.push(t("placementUnavailable"));
  } else {
    const age = formatAge(l.age);
    parts.push(age ? t("age", { age }) : t("ageUnknown"));
    const grade = formatGradeBand(l.gradeBand);
    if (grade) parts.push(gradeBandText(t, grade));
  }
  const streak = formatStreak(l.streakDays, opts.streakReadFailed ?? false);
  if (streak !== null) parts.push(t("streak", { streak }));
  return parts.join(" · ");
}
