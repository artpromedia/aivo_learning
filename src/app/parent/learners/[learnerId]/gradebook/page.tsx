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

// PHASE-3: a real Gradebook needs a Grade/Score contract type; for Phase 1 we
// surface lesson runs as the gradebook rows.
export default function GradebookTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.gradebook");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);

  if (runs.status === "loading") return <Loading label={tc("states.loading")} />;
  if (runs.status === "error") {
    return <ErrorState onRetry={runs.reload} retryLabel={tc("actions.tryAgain")} onGetHelp={() => undefined} helpLabel={tc("actions.getHelp")} />;
  }
  const rows = runs.data ?? [];

  const statusLabel = (s: string) => (s === "completed" ? t("graded") : s === "in_progress" ? t("inProgress") : t("ready"));
  const statusTone = (s: string) =>
    s === "completed" ? "bg-emerald-50 text-emerald-600" : s === "in_progress" ? "bg-amber-50 text-amber-700" : "bg-sky-50 text-sky-600";

  return (
    <Card padding="lg">
      <div className="font-heading text-base font-bold text-ink">{t("title")}</div>
      <p className="mb-4 mt-0.5 text-[13px] text-muted">{t("subtitle")}</p>
      {rows.length === 0 ? (
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      ) : (
        <>
          <div className="grid grid-cols-[2fr_1.2fr_1fr] gap-2.5 border-b border-subtle py-2.5 text-[11px] font-extrabold uppercase tracking-wide text-muted-faint">
            <span>{t("assignment")}</span>
            <span>{t("subject")}</span>
            <span>{t("status")}</span>
          </div>
          {rows.map((r) => (
            <div key={r.id} className="grid grid-cols-[2fr_1.2fr_1fr] items-center gap-2.5 border-b border-subtle py-3 text-[13px] last:border-0">
              <span className="font-bold text-ink">{r.title}</span>
              <span className="text-muted">{ts(r.subject)}</span>
              <span>
                <span className={cn("rounded-full px-2.5 py-1 text-[11px] font-extrabold", statusTone(r.status))}>
                  {statusLabel(r.status)}
                </span>
              </span>
            </div>
          ))}
        </>
      )}
    </Card>
  );
}
