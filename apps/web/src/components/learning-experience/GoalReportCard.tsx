"use client";

import * as React from "react";
import { useTranslations } from "next-intl";
import { getProjectGoalReport, type GoalReport } from "@/lib/api/learning-experience/projects";

/**
 * Coordinated-unit goal report: one honest status per goal, assigned goals
 * first. Each goal shows only its own reviewed work; a finished project never
 * reads as "all goals met".
 */
export function GoalReportCard({ projectId }: { projectId: string }) {
  const t = useTranslations("learningExperience.projects.goalReport");
  const [report, setReport] = React.useState<GoalReport | null>(null);
  React.useEffect(() => {
    let live = true;
    void getProjectGoalReport(projectId).then((r) => {
      if (live && r.status === "success" && r.data) setReport(r.data);
    });
    return () => {
      live = false;
    };
  }, [projectId]);
  if (!report || report.goals.length === 0) return null;
  return (
    <section className="rounded-card border border-subtle bg-card p-5" data-testid="goal-report" aria-labelledby="goal-report-title">
      <h2 id="goal-report-title" className="font-heading text-lg font-bold text-ink">{t("title")}</h2>
      <ul className="mt-3 space-y-2">
        {report.goals.map((g) => (
          <li key={g.ref} className="rounded-lg border border-subtle px-3 py-2" data-goal={g.ref} data-status={g.status}>
            <div className="flex flex-wrap items-center justify-between gap-2">
              <span className="font-semibold text-ink">{g.label}</span>
              <span className="text-sm font-bold text-ink">{t(`statuses.${g.status}`)}</span>
            </div>
            <p className="text-xs text-muted">
              {t(g.role === "assigned" ? "assigned" : "project")}
              {g.notEligible.length ? ` · ${t("notCounted", { count: g.notEligible.length })}` : ""}
            </p>
          </li>
        ))}
      </ul>
      <p className="mt-3 text-sm text-muted">{t("note")}</p>
    </section>
  );
}
