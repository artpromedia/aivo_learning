"use client";

/**
 * WS8 E — the learner's goal card: today's goal in learner words plus the
 * ONE learner-visible trace of a prerequisite bridge ("quick warm-up first").
 * Dignity rules: no grade labels, no "below level", no comparison; the
 * supports are named as helps, never as deficits. Reads the server's
 * lessonGoal verbatim; absent ⇒ renders nothing.
 */
import * as React from "react";
import { Image as ImageIcon, ListChecks, Sparkles, Volume2, type LucideIcon } from "lucide-react";
import { useTranslations } from "next-intl";
import type { LessonGoal, TutorShellIdentity } from "@aivo/lesson-shell/client";
import { BridgeCopy } from "@/components/adaptive/BridgeCopy";
import { classAlignmentOf, goalObjectiveRole } from "./WhyLessonChip";

const SUPPORT_ICON: Record<LessonGoal["supports"][number], LucideIcon> = {
  read_aloud: Volume2,
  visuals: ImageIcon,
  small_steps: ListChecks,
};

export function GoalCard({
  goal,
  tutor,
  largeText,
  curriculumSource,
}: {
  goal: LessonGoal | null | undefined;
  tutor: TutorShellIdentity;
  largeText?: boolean;
  /** FX07: the serve's persisted curriculum source (class claims need a class plan). */
  curriculumSource?: string | null;
}) {
  const t = useTranslations("learner.lesson.goal");
  if (!goal) return null;
  // B23/C1: a practice serve shows the SERVED lesson's own goal with a
  // Practice label — the planner objective never renders above a lesson that
  // teaches something else. Absent kind = legacy payload = objective.
  const practice = goal.kind === "practice";
  // BX02: this session is the subject's placement probe. No objective claim.
  const probe = (goal as { kind?: string }).kind === "probe";
  // FX07: "from your class" only when the server bound this serve to the
  // class objective (target) or a bridge to it, never from provenance alone.
  const aligned = classAlignmentOf(curriculumSource, goalObjectiveRole(goal));
  return (
    <section
      aria-label={t("label")}
      data-testid="lesson-goal-card"
      className="mt-3 rounded-2xl border px-4 py-3"
      style={{ background: tutor.tint, borderColor: tutor.border }}
    >
      <div className="text-xs font-extrabold uppercase tracking-wide text-ink/60">{t("label")}</div>
      {aligned ? (
        <p data-testid="lesson-goal-class" data-alignment={aligned} className="mt-0.5 text-xs font-bold text-ink/75">
          {t(aligned === "target" ? "fromClass" : "towardClass")}
        </p>
      ) : null}
      <p className={`mt-0.5 font-heading font-bold text-ink ${largeText ? "text-xl" : "text-base"}`} data-testid={probe ? "lesson-goal-probe" : practice ? "lesson-goal-practice" : undefined}>
        {probe ? t("probe", { tutor: tutor.name }) : practice ? t("practice", { title: goal.goal }) : goal.goal}
      </p>
      {probe ? (
        <p data-testid="lesson-goal-probe-note" className="mt-0.5 text-xs leading-snug text-ink/70">
          {t("probeNote", { tutor: tutor.name })}
        </p>
      ) : practice ? (
        <p data-testid="lesson-goal-practice-note" className="mt-0.5 text-xs leading-snug text-ink/70">
          {t("practiceNote")}
        </p>
      ) : null}
      {goal.warmUp ? (
        <p data-testid="lesson-warmup-chip" className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-xs font-bold text-ink">
          <Sparkles className="size-3.5" aria-hidden /> {t("warmUp", { skill: goal.warmUp })}
        </p>
      ) : null}
      {/* D08: the server's bridgeKind names WHAT the bridge is; role stays bridge. */}
      <BridgeCopy kind={goal.bridgeKind} audience="learner" plannedSessions={goal.plannedSessions} />
      {goal.supports.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("supportsLabel")}>
          {goal.supports.map((s) => (
            <li key={s} className="rounded-full bg-white/70 px-2 py-0.5 text-xs font-bold text-ink/80">
              {React.createElement(SUPPORT_ICON[s], { className: "me-1 inline size-3.5", "aria-hidden": true })}
              {t(`supports.${s}`)}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
