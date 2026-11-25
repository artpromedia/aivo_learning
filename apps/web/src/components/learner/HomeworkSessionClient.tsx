"use client";

/**
 * Homework working surface: the Tutor-Led Homework Studio over ONE uploaded
 * assignment.
 *
 * Opens or resumes a REAL tutor-svc homework session
 * (POST /api/tutors/homework/session/start with a per-mount Idempotency-Key)
 * for the assignment created by the upload flow, then hands the session's own
 * adapted + raw problems, prior messages, and saved runtimeState to
 * HomeworkWorkspace.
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
import { DiscoveryHoldScreen } from "./DiscoveryHoldScreen";
import { discoveryFailure } from "@/lib/discovery-hold";

function problemText(p: HomeworkProblem): string {
  if (typeof p === "string") return p;
  return p.adapted || p.problem_text || p.original || p.text || "";
}

function tutorFromSku(tutorSku: string | undefined): TutorShellDefinition | null {
  if (!tutorSku || !isTutorSku(tutorSku)) return null;
  return TUTOR_SHELLS[getTutorKeyForTutorSku(tutorSku)] ?? null;
}

function makeStartKey(learnerId: string, assignmentId: string): string {
  if (typeof crypto !== "undefined" && typeof crypto.randomUUID === "function") {
    return `hw-start-${learnerId}-${assignmentId}-${crypto.randomUUID()}`;
  }
  return `hw-start-${learnerId}-${assignmentId}-${Date.now()}`;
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
  const msg = (key: string, fallback: string) => (t.has(key) ? t(key) : fallback);

  const startKeyRef = React.useRef<{ pair: string; key: string } | null>(null);
  const pair = `${learnerId}:${assignmentId}`;
  if (!startKeyRef.current || startKeyRef.current.pair !== pair) {
    startKeyRef.current = { pair, key: makeStartKey(learnerId, assignmentId) };
  }

  // startHomeworkSession creates or resumes an active session idempotently.
  const session = useResult(
    () => api.startHomeworkSession(learnerId, assignmentId, { idempotencyKey: startKeyRef.current?.key }),
    [learnerId, assignmentId],
  );

  const { resolution } = useLearnerPresentation(learnerId);
  const profile = supportProfileForMode(resolution.mode);
  const readingVars = useLearnerReadingPrefs(learnerId);

  const problems = React.useMemo(() => {
    if (session.status !== "success" || !session.data) return [];
    const adapted = (session.data.adaptedProblems ?? []).filter((p) => problemText(p));
    if (adapted.length > 0) return adapted;
    return (session.data.extractedProblems ?? []).filter((p) => problemText(p));
  }, [session.status, session.data]);

  const tutor = tutorFromSku(session.status === "success" ? session.data?.tutorSku : undefined);
  const discoveryGate = session.status === "error" ? discoveryFailure(session.error) : null;

  if (discoveryGate) {
    return (
      <DiscoveryHoldScreen
        learnerId={learnerId}
        temporary={discoveryGate === "unavailable"}
        onRetry={discoveryGate === "unavailable" ? session.reload : undefined}
      />
    );
  }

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
          <ErrorState
            onRetry={() => {
              startKeyRef.current = { pair, key: makeStartKey(learnerId, assignmentId) };
              session.reload();
            }}
            retryLabel={tc("actions.tryAgain")}
            helpLabel={tc("actions.getHelp")}
          />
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
