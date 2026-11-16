"use client";

import { useTranslations } from "next-intl";
import { resolveLearnerOutcome, type LearnerOutcomeInput } from "@/lib/lesson-shell/learnerOutcome";

export function LessonPhaseStrip({ step, answer, lessonGoal, register, bridgeShown = false }: Pick<LearnerOutcomeInput, "step" | "answer" | "lessonGoal" | "register"> & { bridgeShown?: boolean }) {
  const t = useTranslations("learnerOutcome");
  const outcome = resolveLearnerOutcome({ step, answer, lessonGoal, register });
  const bridge = outcome.kind === "bridge" && !bridgeShown && typeof outcome.learner.values.goal === "string";
  const evidence = answer?.validity === "unscored" ? null
    : outcome.adult.evidence === "independent" && outcome.adult.countsTowardMastery ? "independent"
      : outcome.adult.evidence === "guided" || outcome.adult.evidence === "supported" ? "supported"
        : outcome.adult.evidence === "access_barrier" ? "access_barrier" : null;
  if (!step?.purpose && !bridge && !evidence) return null;
  return (
    <section aria-label={t("phaseLabel")} className="mt-3 rounded-card border border-default bg-surface px-4 py-3 text-sm text-ink" data-testid="lesson-phase-strip">
      {step?.purpose && <h2 className="font-heading font-semibold">{t(`phase.${step.purpose}`)}</h2>}
      {bridge && <p>{t("bridgeLine", outcome.learner.values)}</p>}
      <div role="status" aria-live="polite" aria-atomic="true">
        {evidence && <p className="mt-1" data-testid="lesson-evidence-line">{t(`evidence.${evidence}`)}</p>}
      </div>
    </section>
  );
}
