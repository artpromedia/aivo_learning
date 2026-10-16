"use client";

/**
 * D05 §16 lesson-header progress rows — "Warm-up: {skill}" and
 * "Assignment {answered} of {total}", straight from the server's `progress`
 * (target-role steps only; a bridge-only lesson has `assignment` but the
 * counts never move). Each row renders only when its part is present —
 * a lesson with no entry context renders neither.
 */
import { useTranslations } from "next-intl";

export interface AssignmentProgressShape {
  warmup: { skill: string; state: "not_started" | "in_progress" | "done" } | null;
  assignment: { answered: number; total: number } | null;
}

export function AssignmentProgress({ progress }: { progress: AssignmentProgressShape | null | undefined }) {
  const t = useTranslations("learner.lesson");
  if (!progress || (!progress.warmup && !progress.assignment)) return null;
  return (
    <div data-testid="assignment-progress" className="flex flex-col gap-0.5">
      {progress.warmup ? (
        <p className="text-[12px] font-bold text-slate-500" data-testid="assignment-progress-warmup">
          {t("entryWarmup", { skill: progress.warmup.skill })}
        </p>
      ) : null}
      {progress.assignment ? (
        <p className="text-[12px] font-bold text-slate-500" data-testid="assignment-progress-count">
          {t("entryAssignmentCount", {
            answered: progress.assignment.answered,
            total: progress.assignment.total,
          })}
        </p>
      ) : null}
    </div>
  );
}
