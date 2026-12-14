"use client";

/**
 * Parent Learner Homework Tab (Remediation HI-02).
 *
 * Surfaces BOTH:
 *  1. Uploaded worksheet / photo / text homework assignments (`api.listHomework(learnerId)`)
 *     from `tutor-svc`, labeled truthfully as assisted homework practice (not independent
 *     mastery), with read-only review under the parent session.
 *  2. Assigned / lesson-shell runs (`api.listLessonRuns(learnerId)`).
 *  3. E2E-02: what the Homework Helper cannot do for this child right now
 *     (photo reading, chat) and what the parent can do, from
 *     GET /api/tutors/homework/parent/:parentId (ParentHomeworkHelperStatus).
 */
import * as React from "react";
import { useParams } from "next/navigation";
import { useTranslations } from "next-intl";
import { Shield, BookOpen, FileText } from "lucide-react";
import type { HomeworkAssignment, LessonRun } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { cn } from "@/lib/cn";
import { Button } from "@/components/primitives/Button";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { ParentSectionHeader } from "@/components/parent/inner/ParentSectionHeader";
import { type HomeworkStudioDomainKey, resolveHomeworkStudioDomain } from "@/components/learner/homework/homeworkStudioModel";
import { HomeworkReviewButton } from "@/components/shared/HomeworkOversightReview";
import { ParentHomeworkSolutionHistory } from "@/components/parent/ParentHomeworkSolutionHistory";
import { ParentHomeworkHelperStatus } from "@/components/parent/ParentHomeworkHelperStatus";
import { useParentId } from "@/components/parent/ParentLearnerContext";

const HOMEWORK_SUBJECT_MESSAGES: Record<HomeworkStudioDomainKey, string> = {
  math: "math",
  reading: "ela",
  writing: "ela",
  science: "science",
  history: "history",
  geography: "geography",
  coding: "coding",
  engineering: "stem",
  art: "creative",
  music: "music",
  speech: "speech",
  world_languages: "languages",
  sel: "sel",
  pe_health: "pe",
  life_skills: "life_skills",
  executive_function: "lifeSkills",
};

export default function HomeworkTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.homework");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const tt = useTranslations("parent.learnerProfile.tabs");
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const uploads = useResult(() => api.listHomework(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);
  const parentId = useParentId();

  if (runs.status === "loading" || uploads.status === "loading" || learner.status === "loading") {
    return <Loading label={tc("states.loading")} />;
  }
  if (runs.status === "error" && uploads.status === "error") {
    return (
      <ErrorState
        onRetry={() => {
          runs.reload();
          uploads.reload();
        }}
        retryLabel={tc("actions.tryAgain")}
        helpLabel={tc("actions.getHelp")}
      />
    );
  }

  const name = learner.data?.firstName ?? tc("aLearner");
  const rows = runs.status === "success" ? (runs.data ?? []) : [];
  const uploadedAssignments = (uploads.status === "success" ? (uploads.data ?? []) : []).filter(
    (a) => a.status !== "CANCELLED",
  );

  const cta = (s: string) => (s === "completed" ? t("view") : s === "in_progress" ? t("continue") : t("start"));

  const pinGateHref = (r: LessonRun) => {
    const qs = new URLSearchParams({ learnerId });
    if (learner.data?.firstName) qs.set("name", learner.data.firstName);
    qs.set("run", r.id);
    qs.set("returnTo", r.status === "completed" ? "/learner" : `/learner/stage/${r.tutorId}`);
    return `/onboarding/pin-gate?${qs.toString()}`;
  };

  const uploadStatusLabel = (status: HomeworkAssignment["status"]): string => {
    switch (status) {
      case "COMPLETED":
        return t("uploadComplete");
      case "IN_PROGRESS":
        return t("uploadProgress");
      case "READY":
        return t("uploadReady");
      case "PROCESSING":
        return t("uploadProcessing");
      case "FAILED":
        return t("uploadFailed");
      default:
        return t("uploadReady");
    }
  };

  return (
    <div data-testid="parent-learner-homework-tab">
      <ParentSectionHeader title={tt("homework")} />
      <div className="mb-4 flex items-start gap-3 rounded-card border border-default bg-surface px-4 py-3">
        <Shield className="mt-0.5 size-5 shrink-0 text-action" aria-hidden />
        <p className="text-sm text-ink-2">{t("note", { name })}</p>
      </div>

      <ParentHomeworkHelperStatus parentId={parentId} learnerId={learnerId} name={name} />

      {(runs.status === "error" || uploads.status === "error") && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900"
        >
          <span>{t("partialError")}</span>
          <Button
            variant="secondary"
            size="sm"
            onClick={() => {
              if (runs.status === "error") runs.reload();
              if (uploads.status === "error") uploads.reload();
            }}
          >
            {tc("actions.tryAgain")}
          </Button>
        </div>
      )}

      {runs.status === "success" && uploads.status === "success" && uploadedAssignments.length === 0 && rows.length === 0 ? (
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      ) : (
        <div className="flex flex-col gap-6">
          {uploadedAssignments.length > 0 && (
            <section aria-label={t("uploadsLabel")} data-testid="parent-uploaded-homework-list">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">
                  {t("uploadsHeading")}
                </h2>
                <span className="rounded-chip border border-subtle bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted-strong">
                  {t("assisted")}
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {uploadedAssignments.map((a) => {
                  const domain = resolveHomeworkStudioDomain({
                    subject: a.subject,
                    detectedSubject: a.detectedSubject ?? null,
                  });
                  const statusBadgeText = uploadStatusLabel(a.status);
                  return (
                    <li
                      key={a.id}
                      data-testid={`parent-uploaded-homework-${a.id}`}
                      className="flex flex-wrap items-center gap-3 rounded-card border border-default bg-card px-4 py-3 sm:gap-4"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
                        <FileText className="size-[18px] text-action" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-ink">
                          {t("subjectHomework", { subject: ts(HOMEWORK_SUBJECT_MESSAGES[domain.domainKey]) })}
                        </div>
                        <div className="text-xs text-muted">
                          {t("guidedQuestions", { count: a.problemCount })}
                        </div>
                        <ParentHomeworkSolutionHistory reveals={a.solutionReveals} />
                      </div>
                      <span
                        className={cn(
                          "rounded-chip border px-2 py-0.5 text-xs font-bold",
                          a.status === "COMPLETED"
                            ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                            : a.status === "IN_PROGRESS"
                              ? "border-amber-200 bg-amber-50 text-amber-800"
                              : a.status === "FAILED"
                                ? "border-red-200 bg-red-50 text-red-800"
                                : "border-default bg-surface text-muted-strong",
                        )}
                      >
                        {statusBadgeText}
                      </span>
                      <HomeworkReviewButton assignmentId={a.id} />
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {rows.length > 0 && (
            <section aria-label={t("runsLabel")}>
              {uploadedAssignments.length > 0 && (
                <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-muted-strong">
                  {t("runsLabel")}
                </h2>
              )}
              <ul className="flex flex-col gap-2">
                {rows.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-card border border-default bg-card px-4 py-3 sm:gap-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
                      <BookOpen className="size-[18px] text-action" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-ink">{r.title}</div>
                      <div className="text-xs text-muted">
                        {ts.has(r.subject) ? ts(r.subject) : r.subject}
                      </div>
                    </div>
                    <span
                      className={cn(
                        "rounded-chip border px-2 py-0.5 text-xs font-bold capitalize",
                        r.status === "completed"
                          ? "border-emerald-200 bg-emerald-50 text-emerald-800"
                          : r.status === "in_progress"
                            ? "border-amber-200 bg-amber-50 text-amber-800"
                            : "border-default bg-surface text-muted-strong",
                      )}
                    >
                      {r.status === "completed" ? t("uploadComplete") : r.status === "in_progress" ? t("uploadProgress") : t("uploadReady")}
                    </span>
                    <Button variant="secondary" size="sm" href={pinGateHref(r)}>
                      {cta(r.status)}
                    </Button>
                  </li>
                ))}
              </ul>
            </section>
          )}
        </div>
      )}
    </div>
  );
}
