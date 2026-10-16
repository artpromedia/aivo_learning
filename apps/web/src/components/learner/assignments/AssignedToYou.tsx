"use client";

/**
 * D05 §15 learner "Assigned to you" — REAL teacher assignments from
 * GET /api/learning/learners/:id/assignments. Active cards deep-link into the
 * stage with entrySource=teacher_assigned + the version the card showed, so
 * prepare either binds that objective or answers 409 assignment_changed with
 * currentVersion (AssignmentChangedBanner restarts on it). Withdrawn cards
 * are read-only ("Nothing due — your teacher removed this"), never a dead
 * start button.
 */
import * as React from "react";
import { useFormatter, useTranslations } from "next-intl";
import { useRouter } from "next/navigation";
import { listLearnerAssignments, type LearnerAssignment } from "@/lib/api/lesson-shell";
import { useResult } from "@/lib/api/useResult";

const FOCUS_RING =
  "focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-offset-2";

export function assignmentDueLabel(
  a: LearnerAssignment,
  format: ReturnType<typeof useFormatter>,
): string | null {
  if (!a.dueAt) return null;
  const d = new Date(a.dueAt);
  if (Number.isNaN(d.getTime())) return null;
  // The assignment's own tz is authoritative; fall back to the learner's.
  return format.dateTime(d, {
    dateStyle: "medium",
    ...(a.dueTz ? { timeZone: a.dueTz } : {}),
  });
}

export function AssignmentCard({
  assignment,
  learnerId,
  tutorSlug,
}: {
  assignment: LearnerAssignment;
  learnerId: string;
  /** Tutor the objective snapshot pins (server picked it at create). */
  tutorSlug: string;
}) {
  const t = useTranslations("learner.assignments");
  const format = useFormatter();
  const router = useRouter();
  const withdrawn = assignment.status === "withdrawn";
  const due = assignmentDueLabel(assignment, format);
  const teacher = assignment.teacher?.displayName;

  const start = () => {
    if (withdrawn) return;
    const q = new URLSearchParams({
      mode: "homework",
      assignmentId: assignment.id,
      assignmentVersion: String(assignment.version),
    });
    router.push(`/learner/stage/${encodeURIComponent(tutorSlug)}?${q}`);
  };

  return (
    <li data-testid={`assignment-card-${assignment.id}`}>
      <div className="flex items-center justify-between gap-3 rounded-[14px] border border-indigo-200 bg-white px-4 py-3">
        <div className="min-w-0">
          <p className="truncate text-[14px] font-extrabold text-ink">
            {teacher
              ? t("fromTeacher", { teacher })
              : t("fromSchool")}
          </p>
          <p className="truncate text-[13px] font-bold text-slate-600">
            {assignment.title} · {assignment.subject}
          </p>
          <p className="text-[12px] font-bold text-slate-500">
            {withdrawn
              ? t("withdrawn")
              : due
                ? t("due", { date: due })
                : t("noDue")}
          </p>
        </div>
        {withdrawn ? (
          <span
            aria-disabled="true"
            className="shrink-0 rounded-full bg-slate-100 px-3 py-1.5 text-[12px] font-extrabold text-slate-500"
          >
            {t("nothingDue")}
          </span>
        ) : (
          <button
            type="button"
            onClick={start}
            data-testid={`assignment-start-${assignment.id}`}
            className={`shrink-0 rounded-full bg-indigo-600 px-4 py-2 text-[13px] font-extrabold text-white hover:bg-indigo-500 ${FOCUS_RING} focus-visible:ring-indigo-500`}
          >
            {t("start")}
          </button>
        )}
      </div>
    </li>
  );
}

/** Tutor slug an assignment routes to — the objective snapshot carries it. */
export function assignmentTutorSlug(a: LearnerAssignment): string {
  const snap = a.objectiveSnapshot as { tutorSlug?: string } | null;
  return typeof snap?.tutorSlug === "string" && snap.tutorSlug ? snap.tutorSlug : "nova";
}

export function AssignedToYou({ learnerId }: { learnerId: string }) {
  const t = useTranslations("learner.assignments");
  const list = useResult(() => listLearnerAssignments(learnerId), [learnerId]);
  const items =
    list.status === "success"
      ? (list.data ?? []).filter((a) => a.status === "active" || a.status === "withdrawn")
      : [];
  if (items.length === 0) return null;
  return (
    <section
      aria-label={t("section")}
      data-testid="assigned-to-you"
      className="mt-5 rounded-[18px] border-2 border-indigo-200 bg-indigo-50/50 p-4"
    >
      <h2 className="text-[13px] font-extrabold uppercase tracking-wide text-indigo-800">
        {t("section")}
      </h2>
      <ul className="mt-2.5 flex flex-col gap-2">
        {items.map((a) => (
          <AssignmentCard
            key={a.id}
            assignment={a}
            learnerId={learnerId}
            tutorSlug={assignmentTutorSlug(a)}
          />
        ))}
      </ul>
    </section>
  );
}
