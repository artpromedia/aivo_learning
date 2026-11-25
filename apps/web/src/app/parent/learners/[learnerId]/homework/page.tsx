"use client";

/**
 * Parent Learner Homework Tab (Remediation HI-02).
 *
 * Surfaces BOTH:
 *  1. Uploaded worksheet / photo / text homework assignments (`api.listHomework(learnerId)`)
 *     from `tutor-svc`, labeled truthfully as assisted homework practice (not independent
 *     mastery), with PIN-gate handoff directly to `/learner/homework/[assignmentId]`.
 *  2. Assigned / lesson-shell runs (`api.listLessonRuns(learnerId)`).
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
import { resolveHomeworkStudioDomain } from "@/components/learner/homework/homeworkStudioModel";
import { ParentHomeworkSolutionHistory } from "@/components/parent/ParentHomeworkSolutionHistory";

export default function HomeworkTab() {
  const { learnerId } = useParams<{ learnerId: string }>();
  const t = useTranslations("parent.learnerProfile.homework");
  const ts = useTranslations("tutors.subjects");
  const tc = useTranslations("common");
  const tt = useTranslations("parent.learnerProfile.tabs");
  const runs = useResult(() => api.listLessonRuns(learnerId), [learnerId]);
  const uploads = useResult(() => api.listHomework(learnerId), [learnerId]);
  const learner = useResult(() => api.getLearner(learnerId), [learnerId]);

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

  const uploadPinGateHref = (a: HomeworkAssignment) => {
    const qs = new URLSearchParams({ learnerId });
    if (learner.data?.firstName) qs.set("name", learner.data.firstName);
    qs.set("returnTo", `/learner/homework/${encodeURIComponent(a.id)}`);
    return `/onboarding/pin-gate?${qs.toString()}`;
  };

  const uploadStatusLabel = (status: HomeworkAssignment["status"]): string => {
    switch (status) {
      case "COMPLETED":
        return "Completed practice";
      case "IN_PROGRESS":
        return "In progress";
      case "READY":
        return "Ready";
      case "PROCESSING":
        return "Processing";
      case "FAILED":
        return "Needs clearer photo";
      default:
        return "Ready";
    }
  };

  return (
    <div data-testid="parent-learner-homework-tab">
      <ParentSectionHeader title={tt("homework")} />
      <div className="mb-4 flex items-start gap-3 rounded-card border border-default bg-surface px-4 py-3">
        <Shield className="mt-0.5 size-5 shrink-0 text-action" aria-hidden />
        <p className="text-sm text-ink-2">{t("note", { name })}</p>
      </div>

      {(runs.status === "error" || uploads.status === "error") && (
        <div
          role="status"
          className="mb-4 flex flex-wrap items-center justify-between gap-2 rounded-card border border-amber-200 bg-amber-50 px-4 py-2.5 text-xs font-bold text-amber-900"
        >
          <span>Some homework records couldn&apos;t load right now.</span>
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

      {uploadedAssignments.length === 0 && rows.length === 0 ? (
        <EmptyState title={t("empty")} illustration="coach" variant="compact" />
      ) : (
        <div className="flex flex-col gap-6">
          {uploadedAssignments.length > 0 && (
            <section aria-label="Uploaded homework worksheets" data-testid="parent-uploaded-homework-list">
              <div className="mb-2 flex flex-wrap items-center justify-between gap-2">
                <h2 className="text-xs font-extrabold uppercase tracking-wide text-muted-strong">
                  Uploaded Homework & Guided Worksheets
                </h2>
                <span className="rounded-chip border border-subtle bg-surface px-2.5 py-0.5 text-xs font-semibold text-muted-strong">
                  Assisted practice · never inflated as independent mastery
                </span>
              </div>
              <ul className="flex flex-col gap-2">
                {uploadedAssignments.map((a) => {
                  const domain = resolveHomeworkStudioDomain({
                    subject: a.subject,
                    detectedSubject: a.detectedSubject ?? null,
                  });
                  const statusBadgeText = uploadStatusLabel(a.status);
                  const canOpenUpload = a.status !== "FAILED" && a.status !== "PROCESSING";
                  const actionLabel =
                    a.status === "COMPLETED"
                      ? t("view")
                      : a.status === "IN_PROGRESS"
                        ? t("continue")
                        : t("start");
                  return (
                    <li
                      key={a.id}
                      data-testid={`parent-uploaded-homework-${a.id}`}
                      className="flex flex-wrap items-center gap-3 rounded-card border border-default bg-card px-4 py-3 sm:flex-nowrap sm:gap-4"
                    >
                      <span className="grid size-10 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
                        <FileText className="size-[18px] text-action" aria-hidden />
                      </span>
                      <div className="min-w-0 flex-1">
                        <div className="text-sm font-bold text-ink">
                          {domain.label} Homework
                        </div>
                        <div className="text-xs text-muted">
                          {a.problemCount} {a.problemCount === 1 ? "question" : "questions"} · Guided tutor practice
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
                      {canOpenUpload && (
                        <Button variant="secondary" size="sm" href={uploadPinGateHref(a)}>
                          {actionLabel}
                        </Button>
                      )}
                    </li>
                  );
                })}
              </ul>
            </section>
          )}

          {rows.length > 0 && (
            <section aria-label="Tutor lesson runs">
              {uploadedAssignments.length > 0 && (
                <h2 className="mb-2 text-xs font-extrabold uppercase tracking-wide text-muted-strong">
                  Tutor Lesson & Practice Runs
                </h2>
              )}
              <ul className="flex flex-col gap-2">
                {rows.map((r) => (
                  <li key={r.id} className="flex flex-wrap items-center gap-3 rounded-card border border-default bg-card px-4 py-3 sm:flex-nowrap sm:gap-4">
                    <span className="grid size-10 shrink-0 place-items-center rounded-md border border-subtle bg-surface">
                      <BookOpen className="size-[18px] text-action" aria-hidden />
                    </span>
                    <div className="min-w-0 flex-1">
                      <div className="text-sm font-bold text-ink">{r.title}</div>
                      <div className="text-xs text-muted">
                        {t.has(r.subject) || ts.has?.(r.subject) ? ts(r.subject) : r.subject}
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
                      {r.status.replace("_", " ")}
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
