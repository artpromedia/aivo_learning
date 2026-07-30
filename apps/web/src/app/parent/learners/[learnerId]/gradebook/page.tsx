"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Card } from "@/components/primitives/Card";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";

/**
 * REAL parent gradebook (ADR 0021 / P-16): the learner's teacher-graded
 * assignment rows from the shared learner-scoped gradebook read model
 * (api.getParentGradebook) — points earned/possible, percentage, letter
 * grade, due/graded dates, teacher feedback, and derived missing/assigned
 * status. The lesson-run history that used to stand in for grades lives on
 * the Homework tab where it belongs.
 */
export default function GradebookTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.gradebook");
  const tc = useTranslations("common");
  const book = useResult(() => api.getParentGradebook(learnerId), [learnerId]);

  if (book.status === "loading") return <Loading label={tc("states.loading")} />;
  if (book.status === "error" || !book.data) {
    return <ErrorState onRetry={book.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />;
  }
  const { rows, summary } = book.data;

  const statusLabel = (s: string) =>
    s === "graded" ? t("graded") : s === "missing" ? t("missing") : s === "not_graded" ? t("notGraded") : t("assigned");
  const statusTone = (s: string) =>
    s === "graded"
      ? "bg-emerald-50 text-emerald-600"
      : s === "missing"
        ? "bg-red-50 text-red-600"
        : s === "not_graded"
          ? "bg-amber-50 text-amber-700"
          : "bg-sky-50 text-sky-600";

  return (
    <div className="flex flex-col gap-4">
      <Card padding="lg">
        <div className="font-heading text-base font-bold text-ink">{t("title")}</div>
        <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("subtitle")}</p>
        {summary.weightedPct != null ? (
          <div className="mb-4 flex items-end gap-4">
            <div>
              <div className="text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">{t("overall")}</div>
              <div className="font-heading text-[34px] font-bold text-ink">
                {summary.weightedPct}% <span className="text-[20px] text-primary">{summary.letterGrade}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pb-1.5">
              {summary.byCategory.map((c) => (
                <span key={c.name} className="rounded-full bg-primary/10 px-2.5 py-1 text-[11.5px] font-extrabold text-primary-dark">
                  {c.name} · {c.avgPct}% · {t("gradedOf", { graded: c.gradedCount, total: c.assignmentCount })}
                </span>
              ))}
            </div>
          </div>
        ) : null}
        {rows.length === 0 ? (
          <EmptyState title={t("empty")} illustration="coach" variant="compact" />
        ) : (
          <>
            <div className="grid grid-cols-[2fr_1.2fr_1fr_1fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
              <span>{t("assignment")}</span>
              <span>{t("category")}</span>
              <span>{t("due")}</span>
              <span>{t("points")}</span>
              <span>{t("status")}</span>
            </div>
            {rows.map((r) => (
              <div key={r.assignmentId} className="border-b border-subtle py-3 text-[13px] last:border-0">
                <div className="grid grid-cols-[2fr_1.2fr_1fr_1fr_1fr] items-center gap-2.5">
                  <span className="font-bold text-ink">{r.title}</span>
                  <span className="text-muted">{r.categoryName}</span>
                  <span className="text-muted">{r.dueDate ? new Date(r.dueDate).toLocaleDateString() : "—"}</span>
                  <span className="font-bold text-ink">
                    {r.pointsEarned != null ? `${r.pointsEarned}/${r.maxPoints}` : `—/${r.maxPoints}`}
                    {r.pct != null ? <span className="ml-1 text-[11.5px] font-extrabold text-primary">{r.pct}% {r.letterGrade}</span> : null}
                  </span>
                  <span>
                    <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-extrabold", statusTone(r.status))}>
                      {statusLabel(r.status)}
                    </span>
                  </span>
                </div>
                {r.teacherNotes ? (
                  <div className="mt-1.5 rounded-[10px] bg-slate-50 px-3 py-2 text-[12.5px] text-muted-strong">
                    <span className="font-extrabold">{t("feedback")}: </span>
                    {r.teacherNotes}
                  </div>
                ) : null}
              </div>
            ))}
          </>
        )}
      </Card>
    </div>
  );
}
