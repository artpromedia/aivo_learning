"use client";

import { TeacherSurface } from "@/components/teacher/ui/TeacherSurface";
import { TeacherPageHeader, TeacherSection, TeacherStateFrame } from "@/components/teacher/ui/TeacherPage";
import * as React from "react";
import { useTranslations } from "next-intl";
import { useResult } from "@/lib/api/useResult";
import { getLearningContexts, listWeeklyPlans, type LearningContext } from "@/lib/api/weekly-plans";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { LearningContextPicker } from "@/components/teacher/weekly/LearningContextPicker";
import { WeeklyPlanUpload } from "@/components/teacher/weekly/WeeklyPlanUpload";
import { WeeklyPlanList } from "@/components/teacher/weekly/WeeklyPlanList";
import { EffectiveLessonPreview } from "@/components/teacher/classroom-sync/EffectiveLessonPreview";

/**
 * ★Teacher Weekly Learning (D07/CC-14): direct syllabus + weekly-plan
 * instruction for homeschool, out-of-school and no-LMS classes — a
 * complete operating mode, never an LMS-error fallback.
 *
 * Contexts are relationship-based; switching context REMOUNTS the compose
 * form (key=) so drafts, attachments and cached state never carry to
 * another child. The per-learner preview reuses the SAME delivery
 * resolver as lessons (R07); two children on one plan can and should
 * differ.
 */
export default function TeacherWeeklyPage() {
  const t = useTranslations("teacher.weekly");
  const contexts = useResult(() => getLearningContexts(), []);
  const [selected, setSelected] = React.useState<LearningContext | null>(null);

  const list = contexts.status === "success" ? (contexts.data ?? []) : [];
  const active = selected ?? list[0] ?? null;

  const plans = useResult(
    () =>
      active
        ? listWeeklyPlans(active.kind === "learner" ? "LEARNER" : "CLASSROOM", active.id)
        : Promise.resolve({ status: "success" as const, data: [] }),
    [active?.id],
  );

  if (contexts.status === "loading") return <TeacherSurface><TeacherPageHeader title={t("title")} description={t("lead")} /><TeacherStateFrame><Loading label={t("title")} /></TeacherStateFrame></TeacherSurface>;
  if (contexts.status === "error") {
    return (
      <TeacherSurface>
        <TeacherPageHeader title={t("title")} description={t("lead")} />
        <div className="mt-6 max-w-xl">
          <ErrorState onRetry={contexts.reload} />
        </div>
      </TeacherSurface>
    );
  }
  if (list.length === 0) {
    return (
      <TeacherSurface className="max-w-3xl space-y-5 py-6"><TeacherPageHeader title={t("title")} description={t("lead")} />
        <EmptyState title={t("noContextsTitle")} body={t("noContextsBody")} variant="compact" />
      </TeacherSurface>
    );
  }

  return (
    <TeacherSurface className="space-y-5">
      <TeacherPageHeader title={t("title")} description={t("lead")} />

      <TeacherSection><LearningContextPicker contexts={list} selectedId={active?.id ?? null} onSelect={setSelected} /></TeacherSection>

      {active && (
        <>
          {/* key= remounts on context switch: drafts NEVER carry across children. */}
          <WeeklyPlanUpload key={active.id} context={active} onSaved={() => plans.reload()} />

          <section aria-labelledby="weekly-list-title" className="space-y-3 rounded-md border border-default bg-card p-4 sm:p-5">
            <h2 id="weekly-list-title" className="text-base font-bold text-ink">
              {t("listTitle")}
            </h2>
            {plans.status === "loading" && <Loading label={t("listTitle")} />}
            {plans.status === "error" && <ErrorState onRetry={plans.reload} />}
            {plans.status === "success" && (
              <WeeklyPlanList plans={plans.data ?? []} onChanged={() => plans.reload()} />
            )}
          </section>

          {active.kind === "learner" &&
            (() => {
              // B10: the preview subject is the CURRENT plan's subject — a
              // Reading plan must never preview as Math. Preference order:
              // the active plan, any live plan, then the context's own
              // subject; with no subject known there is no preview to show.
              const livePlans = (plans.status === "success" ? (plans.data ?? []) : []).filter(
                (p) => p.state !== "SUPERSEDED" && p.state !== "WITHDRAWN",
              );
              const planSubject =
                livePlans.find((p) => p.status === "active")?.subject ?? livePlans[0]?.subject;
              const previewSubject = planSubject ?? active.subject ?? null;
              return previewSubject ? (
                <EffectiveLessonPreview
                  subject={previewSubject}
                  learners={[{ id: active.id, name: active.name }]}
                />
              ) : null;
            })()}
        </>
      )}
    </TeacherSurface>
  );
}
