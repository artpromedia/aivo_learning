"use client";

/**
 * WS8 E — the learner's goal card: today's goal in learner words plus the
 * ONE learner-visible trace of a prerequisite bridge ("quick warm-up first").
 * Dignity rules: no grade labels, no "below level", no comparison; the
 * supports are named as helps, never as deficits. Reads the server's
 * lessonGoal verbatim; absent ⇒ renders nothing.
 */
import * as React from "react";
import { useTranslations } from "next-intl";
import type { LessonGoal, TutorShellIdentity } from "@aivo/lesson-shell";
import { BridgeCopy } from "@/components/adaptive/BridgeCopy";

const SUPPORT_ICON: Record<LessonGoal["supports"][number], string> = {
  read_aloud: "🔊",
  visuals: "🖼️",
  small_steps: "🪜",
};

export function GoalCard({ goal, tutor, largeText }: { goal: LessonGoal | null | undefined; tutor: TutorShellIdentity; largeText?: boolean }) {
  const t = useTranslations("learner.lesson.goal");
  if (!goal) return null;
  // Truthfulness (coverage-reality gap 1): a practice serve renders the
  // SERVED lesson's own goal under a Practice label — never "Today's goal"
  // framing for an objective the lesson does not teach. No grade labels.
  const practice = goal.kind === "practice";
  return (
    <section
      aria-label={practice ? t("practice", { title: goal.goal }) : t("label")}
      data-testid="lesson-goal-card"
      className="mt-3 rounded-2xl border px-4 py-3"
      style={{ background: tutor.tint, borderColor: tutor.border }}
    >
      {practice ? (
        <>
          <p data-testid="lesson-goal-practice" className={`font-heading font-bold text-ink ${largeText ? "text-[20px]" : "text-[16px]"}`}>
            {t("practice", { title: goal.goal })}
          </p>
          <p className="mt-0.5 text-[12.5px] font-semibold text-ink/70">{t("practiceNote")}</p>
        </>
      ) : (
        <>
          <div className="text-[10.5px] font-extrabold uppercase tracking-wide text-ink/60">{t("label")}</div>
          <p className={`mt-0.5 font-heading font-bold text-ink ${largeText ? "text-[20px]" : "text-[16px]"}`}>{goal.goal}</p>
        </>
      )}
      {goal.warmUp ? (
        <p data-testid="lesson-warmup-chip" className="mt-1.5 inline-flex items-center gap-1 rounded-full bg-white/80 px-2.5 py-0.5 text-[12px] font-bold text-ink">
          ✦ {t("warmUp", { skill: goal.warmUp })}
        </p>
      ) : null}
      {/* D08: the server's bridgeKind names WHAT the bridge is; role stays bridge. */}
      <BridgeCopy kind={goal.bridgeKind} audience="learner" plannedSessions={goal.plannedSessions} />
      {goal.supports.length ? (
        <ul className="mt-2 flex flex-wrap gap-1.5" aria-label={t("supportsLabel")}>
          {goal.supports.map((s) => (
            <li key={s} className="rounded-full bg-white/70 px-2 py-0.5 text-[11px] font-bold text-ink/80">
              {SUPPORT_ICON[s]} {t(`supports.${s}`)}
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  );
}
