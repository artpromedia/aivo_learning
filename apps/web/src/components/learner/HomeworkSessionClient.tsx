"use client";

/**
 * Homework working surface: the W3 one-problem workspace over ONE uploaded
 * assignment.
 *
 * Opens a REAL tutor-svc homework session (POST /api/tutors/homework/session/start)
 * for the assignment created by the upload flow, then hands the session's own
 * adapted problems to the HomeworkWorkspace (components/learner/homework):
 * one problem at a time, the shared help ladder, the real contextual chat
 * (/api/tutors/homework/session/:id/message, where ai-svc receives the adapted
 * problems as homework_context), per-item progress over the real item-event
 * API, and the real complete endpoint. No fabricated problems, no client-side
 * grading, no fake success states.
 */

import * as React from "react";
import Link from "next/link";
import { useTranslations } from "next-intl";
import { ChevronLeft } from "lucide-react";
import { getTutorKeyForTutorSku, isTutorSku } from "@aivo/billing-entitlements";
import { TUTOR_SHELLS, type TutorShellDefinition } from "@aivo/lesson-shell/client";
import type { HomeworkProblem } from "@/lib/contracts/types";
import * as api from "@/lib/api";
import { useResult } from "@/lib/api/useResult";
import { useLearnerReadingPrefs } from "@/hooks/useLearnerReadingPrefs";
import { useLearnerPresentation } from "@/hooks/useLearnerPresentation";
import { supportProfileForMode } from "@/components/learner/homework/supportProfile";
import { Loading } from "@/components/states/Loading";
import { ErrorState } from "@/components/states/ErrorState";
import { EmptyState } from "@/components/states/EmptyState";
import { Button } from "@/components/primitives/Button";
import { HomeworkWorkspace } from "./homework/HomeworkWorkspace";

function problemText(p: HomeworkProblem): string {
  // tutor-svc falls back to RAW OCR problems (plain strings) when adaptation
  // fails: a string row is a real problem, not an empty one.
  if (typeof p === "string") return p;
  return p.adapted || p.problem_text || p.original || p.text || "";
}

/** Subject tutor from the session's real tutorSku via the canonical registry. */
function tutorFromSku(tutorSku: string | undefined): TutorShellDefinition | null {
  if (!tutorSku || !isTutorSku(tutorSku)) return null;
  return TUTOR_SHELLS[getTutorKeyForTutorSku(tutorSku)] ?? null;
}

export function HomeworkSessionClient({
  learnerId,
  assignmentId,
  speechCaptureEnabled,
}: {
  learnerId: string;
  assignmentId: string;
  speechCaptureEnabled: boolean;
}) {
  const t = useTranslations("homeworkHelper");
  const tc = useTranslations("common");
  // i18n keys under homeworkHelper.session.* predate this workspace; keep the
  // honest English fallback for any key a locale build lags behind on.
  const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);

  // startHomeworkSession is a METERED WRITE: it creates the session and
  // spends tutor time. It stays exactly one call, keyed to the identifiers
  // only, so nothing added here can cause a second session to be spent.
  const session = useResult(
    () => api.startHomeworkSession(learnerId, assignmentId),
    [learnerId, assignmentId],
  );
  // §10 profile deltas come from the SHARED presentation resolution: a read
  // that has not landed (or has failed) resolves to cached_safe or
  // safe_unknown, never to the least supported rendering. Inside the learner
  // shell this inherits the shell's one read rather than firing its own.
  const { resolution } = useLearnerPresentation(learnerId);
  const profile = supportProfileForMode(resolution.mode);
  // Saved reading prefs (dyslexia-friendly face/size/spacing) stamp the
  // workspace root; the problem text consumes the vars directly.
  const readingVars = useLearnerReadingPrefs(learnerId);

  const problems = React.useMemo(
    () => (session.status === "success" ? (session.data?.adaptedProblems ?? []) : []).filter((p) => problemText(p)),
    [session.status, session.data],
  );
  const tutor = tutorFromSku(session.status === "success" ? session.data?.tutorSku : undefined);

  return (
    <div
      className="mx-auto max-w-[1200px] px-4 pb-16 pt-2 sm:px-6"
      data-testid="homework-session-root"
      data-record={assignmentId}
      style={{ ...readingVars } as React.CSSProperties}
    >
      <div className="mb-5 flex items-center justify-between gap-3">
        <Link href="/learner/homework" className="flex items-center gap-1.5 rounded-input border border-subtle bg-white px-[18px] py-2.5 text-sm font-bold text-primary">
          <ChevronLeft className="size-4" aria-hidden /> {t("title")}
        </Link>
        {session.status === "success" && session.data && (
          <span
            className="rounded-input px-4 py-2 text-xs font-extrabold uppercase tracking-wide"
            style={{ background: "#F0FDFA", border: "1px solid #99F6E4", color: "#0F766E" }}
          >
            {tutor ? `${session.data.subject} · ${tutor.name}` : session.data.subject}
          </span>
        )}
      </div>

      {session.status === "loading" && <Loading label={tc("states.loading")} />}
      {session.status === "error" && (
        <div className="mx-auto max-w-md py-10">
          <ErrorState onRetry={session.reload} retryLabel={tc("actions.tryAgain")} helpLabel={tc("actions.getHelp")} />
        </div>
      )}

      {session.status === "success" && problems.length === 0 && (
        <EmptyState
          title={msg("session.emptyTitle", "I couldn't read any problems from this homework")}
          body={msg("session.emptyBody", "Let's try again with a clearer photo, or type the question instead.")}
          illustration="coach"
          action={
            <Button href="/learner/homework">{msg("session.backToUpload", "Try another upload")}</Button>
          }
        />
      )}

      {session.status === "success" && session.data && problems.length > 0 && (
        <HomeworkWorkspace
          learnerId={learnerId}
          assignmentId={assignmentId}
          session={session.data}
          problems={problems}
          profile={profile}
          tutor={tutor}
          captureEnabled={speechCaptureEnabled}
        />
      )}
    </div>
  );
}
