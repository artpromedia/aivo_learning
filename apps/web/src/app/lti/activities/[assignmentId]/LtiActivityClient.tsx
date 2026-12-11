"use client";

import * as React from "react";
import Link from "next/link";
import { AlertCircle, ArrowRight, BookOpen, CheckCircle2, Loader2, ShieldCheck } from "lucide-react";

interface ResolvedAssignmentPayload {
  assignment: {
    id: string;
    tenantId: string;
    provider: string;
    activityType: string;
    activityId: string;
    title: string;
    gradingMode: string;
    scoreMaximum: number;
    status: string;
    classroomId: string | null;
    classroomName: string | null;
    externalCourseId: string | null;
    resourceLinkBound: boolean;
    lineitemBound: boolean;
  };
  activity: {
    activityType: string;
    activityId: string;
    title: string;
    subject: string | null;
    gradeBand: string | null;
  } | null;
  viewerRole: string;
  learnerId: string | null;
}

function tutorSlugForSubject(subject: string | null | undefined): string {
  switch ((subject ?? "").toLowerCase()) {
    case "reading":
    case "ela":
    case "writing":
      return "story";
    case "science":
      return "spark";
    case "social_studies":
      return "atlas";
    default:
      return "nova";
  }
}

function buildLearnerLaunchHref(
  assignment: ResolvedAssignmentPayload["assignment"],
  activity: ResolvedAssignmentPayload["activity"],
): string {
  if (assignment.activityType === "homework") {
    return `/learner/homework/${encodeURIComponent(assignment.activityId)}`;
  }
  const slug = tutorSlugForSubject(activity?.subject);
  const qs = new URLSearchParams({
    assignmentId: assignment.id,
    topic: assignment.activityId,
  });
  if (assignment.activityType === "lesson") {
    qs.set("mode", "lesson");
  }
  return `/learner/stage/${encodeURIComponent(slug)}?${qs.toString()}`;
}

function describeAssignmentError(code: string, detail?: string): { title: string; body: string } {
  switch (code) {
    case "assignment_not_found":
      return {
        title: "Assignment not found",
        body: "This LMS assignment does not exist in your district or is no longer available.",
      };
    case "deployment_inactive":
    case "connection_inactive":
      return {
        title: "LMS integration inactive",
        body: "The LMS deployment or classroom connection backing this assignment has been deactivated or revoked.",
      };
    case "feature_disabled":
    case "feature_killed":
      return {
        title: "LMS assignment launch disabled",
        body: "LMS launches are not currently enabled for your district.",
      };
    case "provider_policy_blocked":
      return {
        title: "Blocked by provider policy",
        body: detail || "Platform governance policy currently blocks launches for this LMS provider.",
      };
    case "assignment_pending_link":
      return {
        title: "Launch from your LMS course link",
        body:
          detail ||
          "Open this assignment directly from your LMS course module so AIVO can bind your personal gradebook link.",
      };
    case "assignment_archived":
      return {
        title: "Assignment archived",
        body: "Your teacher has archived this assignment, so new submissions are closed.",
      };
    case "consent_basis_missing":
      return {
        title: "District data consent required",
        body: "Student data consent has not yet been recorded for your district.",
      };
    case "not_enrolled_in_classroom":
      return {
        title: "Not enrolled in this class",
        body: "Your learner account is not enrolled in the AIVO classroom linked to this LMS assignment.",
      };
    case "not_course_teacher":
    case "forbidden":
      return {
        title: "Access denied",
        body: "Your account does not have permission to open this classroom assignment.",
      };
    case "unauthorized":
      return {
        title: "Session expired",
        body: "Your AIVO launch session has expired. Please relaunch the assignment from your LMS.",
      };
    default:
      return {
        title: "Unable to open assignment",
        body: detail || `Could not resolve assignment (${code}).`,
      };
  }
}

export function LtiActivityClient({ assignmentId }: { assignmentId: string }) {
  const [loading, setLoading] = React.useState(true);
  const [data, setData] = React.useState<ResolvedAssignmentPayload | null>(null);
  const [error, setError] = React.useState<{ code: string; detail?: string } | null>(null);

  React.useEffect(() => {
    let alive = true;
    setLoading(true);
    setError(null);

    void (async () => {
      try {
        const res = await fetch(
          `/api/bff/integrations/api/lti/assignments/${encodeURIComponent(assignmentId)}`,
          {
            method: "GET",
            credentials: "include",
          },
        );
        const body = (await res.json().catch(() => ({}))) as Partial<ResolvedAssignmentPayload> & {
          error?: string;
          detail?: string;
        };
        if (!alive) return;

        if (!res.ok || !body.assignment) {
          setError({
            code: body.error ?? `http_${res.status}`,
            detail: body.detail,
          });
          setData(null);
          return;
        }

        setData(body as ResolvedAssignmentPayload);
      } catch {
        if (!alive) return;
        setError({ code: "network_error", detail: "Could not reach AIVO assignment service." });
      } finally {
        if (alive) setLoading(false);
      }
    })();

    return () => {
      alive = false;
    };
  }, [assignmentId]);

  if (loading) {
    return (
      <div
        data-testid="lti-activity-loading"
        className="mx-auto flex max-w-xl items-center gap-3 rounded-card border border-default bg-card p-6 text-base font-semibold text-slate-700 shadow-sm"
      >
        <Loader2 className="size-5 motion-safe:animate-spin text-primary" aria-hidden="true" />
        Opening your LMS assignment…
      </div>
    );
  }

  if (error || !data) {
    const info = describeAssignmentError(error?.code ?? "unknown", error?.detail);
    return (
      <div
        role="alert"
        data-testid="lti-activity-error"
        data-error-code={error?.code ?? "unknown"}
        className="mx-auto max-w-xl rounded-card border border-default bg-card p-6 shadow-auth"
      >
        <div className="flex items-start gap-3">
          <AlertCircle className="mt-0.5 size-6 shrink-0 text-amber-600" aria-hidden="true" />
          <div>
            <p className="text-xs font-extrabold uppercase tracking-wider text-amber-700">
              LMS Assignment Launch
            </p>
            <h1 className="mt-1 text-lg font-extrabold text-ink">{info.title}</h1>
            <p className="mt-2 text-sm text-muted">{info.body}</p>
          </div>
        </div>
      </div>
    );
  }

  const { assignment, activity, viewerRole } = data;
  const learnerHref = buildLearnerLaunchHref(assignment, activity);
  const isLearner = viewerRole === "LEARNER";

  return (
    <article
      data-testid="lti-activity-ready"
      data-assignment-id={assignment.id}
      className="mx-auto max-w-2xl rounded-card border border-default bg-card p-6 shadow-auth sm:p-8"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="inline-flex items-center gap-1.5 rounded-full bg-primary/10 px-3 py-1 text-xs font-extrabold text-primary">
          <BookOpen className="size-3.5" aria-hidden="true" />
          {assignment.provider === "lti" ? "LTI 1.3 Assignment" : "Classroom Assignment"}
        </span>
        {assignment.lineitemBound ? (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-50 px-3 py-1 text-xs font-extrabold text-emerald-700">
            <CheckCircle2 className="size-3.5" aria-hidden="true" />
            Grade passback active ({assignment.scoreMaximum} pts)
          </span>
        ) : (
          <span className="rounded-full bg-slate-100 px-3 py-1 text-xs font-bold text-muted">
            {assignment.gradingMode === "ungraded"
              ? "Practice (ungraded)"
              : `${assignment.gradingMode} · ${assignment.scoreMaximum} pts`}
          </span>
        )}
      </div>

      <h1 className="mt-4 break-words font-heading text-2xl font-bold text-ink">{assignment.title}</h1>
      {assignment.classroomName ? (
        <p className="mt-1 text-base font-semibold text-muted">Class: {assignment.classroomName}</p>
      ) : null}

      <dl className="mt-5 grid grid-cols-1 gap-3 rounded-input bg-surface p-4 text-base sm:grid-cols-3">
        <div>
          <dt className="font-bold text-muted">Activity</dt>
          <dd className="mt-0.5 break-words font-extrabold text-ink">
            {activity?.title ?? assignment.activityId}
          </dd>
        </div>
        <div>
          <dt className="font-bold text-muted">Type</dt>
          <dd className="mt-0.5 break-words font-extrabold text-ink">{assignment.activityType}</dd>
        </div>
        <div>
          <dt className="font-bold text-muted">Subject</dt>
          <dd className="mt-0.5 break-words font-extrabold capitalize text-ink">
            {activity?.subject ?? "General"}
          </dd>
        </div>
      </dl>

      {isLearner ? (
        <div className="mt-6 flex flex-wrap items-center justify-between gap-4">
          <p className="text-xs text-muted">
            Completing this activity automatically submits your progress back to your class gradebook.
          </p>
          <Link
            href={learnerHref}
            data-testid="lti-activity-start-link"
            className="inline-flex min-h-[64px] w-full items-center justify-center gap-2 rounded-input bg-primary px-5 py-3 text-center text-base font-extrabold text-white hover:bg-primary-dark"
          >
            Start activity
            <ArrowRight className="size-5 shrink-0 rtl:rotate-180" aria-hidden="true" />
          </Link>
        </div>
      ) : (
        <div
          data-testid="lti-activity-instructor-view"
          className="mt-6 flex flex-wrap items-center justify-between gap-4 rounded-xl border border-indigo-100 bg-primary/10 p-4"
        >
          <div className="flex items-start gap-2.5">
            <ShieldCheck className="mt-0.5 size-5 shrink-0 text-primary" aria-hidden="true" />
            <div>
              <p className="text-sm font-extrabold text-ink">Instructor assignment preview</p>
              <p className="mt-0.5 text-xs text-muted">
                {assignment.resourceLinkBound
                  ? "This LMS resource link is bound and ready for student launches."
                  : "Linked via Deep Linking — the LMS resource link binds automatically on the first course launch."}
              </p>
            </div>
          </div>
          <Link
            href="/teacher"
            className="inline-flex min-h-[48px] items-center rounded-lg border border-indigo-200 bg-white px-4 py-2 text-xs font-extrabold text-indigo-800 hover:bg-primary/10"
          >
            Open Teacher Workspace
          </Link>
        </div>
      )}
    </article>
  );
}
