"use client";

import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { STAFF_SECONDARY_BUTTON } from "@/components/staff-iep/ui/StaffPage";
import {
  getGoalLessonContext,
  type GoalLessonContextSkillWire,
  type GoalLessonContextWire,
} from "@/lib/api/iepCanonical";

const unavailable: GoalLessonContextWire = { status: "unavailable", skills: [] };

function SkillPractice({ skill }: { skill: GoalLessonContextSkillWire }) {
  const t = useTranslations("goalLessonPractice");
  const format = useFormatter();
  const { estimate, independentCompletions30d, lastPracticedAt } = skill;
  const date = lastPracticedAt ? new Date(lastPracticedAt) : null;

  return (
    <li className="space-y-2 border-t border-default pt-3">
      <h3 className="break-words font-semibold"><bdi>{skill.title}</bdi></h3>
      <dl className="grid gap-3 sm:grid-cols-3">
        <div>
          <dt className="text-ink-2">{t("estimate")}</dt>
          <dd className="font-semibold">
            {estimate != null && estimate >= 0 && estimate <= 1
              ? format.number(estimate, { style: "percent", maximumFractionDigits: 0 })
              : t("noEstimate")}
          </dd>
        </div>
        <div>
          <dt className="text-ink-2">{t("completions")}</dt>
          <dd className="font-semibold">{format.number(independentCompletions30d)}</dd>
        </div>
        <div>
          <dt className="text-ink-2">{t("lastPractice")}</dt>
          <dd className="font-semibold">
            {date && Number.isFinite(date.getTime())
              ? <time dateTime={date.toISOString()}>{format.dateTime(date, { dateStyle: "medium" })}</time>
              : t("noDate")}
          </dd>
        </div>
      </dl>
    </li>
  );
}

// This read is independent of the measured series and its progress decision.
export function LessonPracticeCard({ goalId }: { goalId: string }) {
  const t = useTranslations("goalLessonPractice");
  const titleId = React.useId();
  const [attempt, setAttempt] = React.useState(0);
  const [result, setResult] = React.useState<{ goalId: string; data: GoalLessonContextWire } | null>(null);

  React.useEffect(() => {
    let active = true;
    async function load() {
      try {
        const response = await getGoalLessonContext(goalId);
        const data = response.status === "success" && response.data ? response.data : unavailable;
        if (active) setResult({ goalId, data });
      } catch {
        if (active) setResult({ goalId, data: unavailable });
      }
    }
    void load();
    return () => { active = false; };
  }, [goalId, attempt]);

  const context = result?.goalId === goalId ? result.data : null;
  if (!context || context.status === "not_applicable") return null;

  return (
    <section
      aria-labelledby={titleId}
      className="space-y-3 rounded-input border border-default bg-card p-4 text-sm text-ink print:hidden"
    >
      <h2 id={titleId} className="font-bold">{t("title")}</h2>
      {context.status === "ready" && context.skills?.length > 0 ? (
        <>
          <p className="text-ink-2">{t("description")}</p>
          <ul className="space-y-3">
            {context.skills.map((skill) => (
              <SkillPractice key={JSON.stringify([skill.skillGraphId, skill.skillId])} skill={skill} />
            ))}
          </ul>
        </>
      ) : context.status === "no_lesson_data" ? (
        <p className="text-ink-2">{t("empty")}</p>
      ) : (
        <>
          <p className="text-ink-2" role="status">{t("unavailable")}</p>
          <button
            type="button"
            className={STAFF_SECONDARY_BUTTON}
            onClick={() => {
              setResult(null);
              setAttempt((previous) => previous + 1);
            }}
          >
            {t("retry")}
          </button>
        </>
      )}
    </section>
  );
}
