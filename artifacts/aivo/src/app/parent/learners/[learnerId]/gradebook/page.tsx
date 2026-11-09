"use client";

import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { ParentSectionCard, ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";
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
      <ParentSectionHeader title={t("title")} description={t("subtitle")} className="mb-0" />
      <ParentSectionCard>
        {summary.weightedPct != null ? (
          <div className="mb-5 flex flex-wrap items-end gap-4 border-b border-subtle pb-5">
            <div>
              <div className="text-xs font-extrabold uppercase tracking-wide text-muted-faint">{t("overall")}</div>
              <div className="font-heading text-3xl font-bold text-ink">
                {summary.weightedPct}% <span className="text-xl text-action">{summary.letterGrade}</span>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 pb-1.5">
              {summary.byCategory.map((c) => (
                <span key={c.name} className="rounded-chip border border-default bg-surface px-2 py-0.5 text-xs font-bold text-ink-2">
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
            <div className="hidden grid-cols-[2fr_1.2fr_1fr_1fr_1fr] gap-3 border-b border-default pb-2 text-xs font-bold uppercase tracking-wide text-muted sm:grid">
              <span>{t("assignment")}</span>
              <span>{t("category")}</span>
              <span>{t("due")}</span>
              <span>{t("points")}</span>
              <span>{t("status")}</span>
            </div>
            {rows.map((r) => (
              <div key={r.assignmentId} className="border-b border-subtle py-3 text-sm last:border-0">
                <div className="grid grid-cols-2 items-center gap-x-3 gap-y-1.5 sm:grid-cols-[2fr_1.2fr_1fr_1fr_1fr]">
                  <span className="col-span-2 font-bold text-ink sm:col-span-1">{r.title}</span>
                  <span className="text-muted">{r.categoryName}</span>
                  <span className="text-muted">{r.dueDate ? new Date(r.dueDate).toLocaleDateString() : "—"}</span>
                  <span className="font-bold text-ink">
                    {r.pointsEarned != null ? `${r.pointsEarned}/${r.maxPoints}` : `—/${r.maxPoints}`}
                    {r.pct != null ? <span className="ml-1 text-xs font-extrabold text-action">{r.pct}% {r.letterGrade}</span> : null}
                  </span>
                  <span>
                    <span className={cn("rounded-chip px-2 py-0.5 text-xs font-bold", statusTone(r.status))}>
                      {statusLabel(r.status)}
                    </span>
                  </span>
                </div>
                {r.teacherNotes ? (
                  <div className="mt-2 rounded-md border border-subtle bg-surface px-3 py-2 text-xs text-muted-strong">
                    <span className="font-extrabold">{t("feedback")}: </span>
                    {r.teacherNotes}
                  </div>
                ) : null}
              </div>
            ))}
          </>
        )}
      </ParentSectionCard>
    </div>
  );
}
