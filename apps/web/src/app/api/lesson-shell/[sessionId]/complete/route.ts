/**
 * POST /api/lesson-shell/:sessionId/complete — close the lesson: mark the
 * session completed, settle any bound Today task occurrence (G2), compute
 * governed objective-level completion receipt (G3), and fold graded
 * independent correctness into the web-local mastery store.
 */
import { and, eq, or } from "drizzle-orm";
import {
  buildSessionSummary,
  getTutorShell,
  tickClock,
  type LessonShellState,
  type TutorShellDefinition,
} from "@aivo/lesson-shell/server";
import {
  CompletionReceiptV2Schema,
  deriveCompletionId,
  mapEvidenceOutcomeToV1MasteryStatus,
  projectCompletionReceiptV2ToV1,
  type AccommodationTreatment,
  type GovernedEvidenceOutcome,
} from "@aivo/tutor-surface-protocol";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import {
  foldShellMasteryIntoBrain,
  getShellSession,
  learnerName,
  logShellEvent,
  saveShell,
  shellOf,
  withLockedShell,
} from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";
import * as s from "@/server/db/schema";
import { completeBrowserFocusSessionsForLesson } from "@/server/services/focus/browserSessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const WEB_MASTERY_CRITERION = 70; // Governed mastery threshold on 0..100 scale

function deriveWebCompletionOutcome(args: {
  mode: "lesson" | "homework";
  scoringMode?: string;
  evidenceAuthority?: string;
  lessonSteps: ReadonlyArray<{ id: string; kind?: string; isCheck?: boolean; objectiveRole?: string }>;
  state: LessonShellState;
  masteryFrom: number;
  masteryTo: number;
  accommodationTreatment: AccommodationTreatment;
}): GovernedEvidenceOutcome {
  if (
    args.mode === "homework" ||
    args.scoringMode === "unscored_reflective" ||
    args.evidenceAuthority === "practice_only" ||
    args.evidenceAuthority === "participation_only"
  ) {
    return "participation_only";
  }
  if (args.accommodationTreatment === "construct_altering") {
    return "supported_practice";
  }

  const graded = args.state.outcomes.filter(
    (o) => o.result === "correct" || o.result === "incorrect" || o.result === "support",
  );
  if (graded.length === 0) {
    return "participation_only";
  }
  const independent = graded.filter((o) => o.practice !== "guided");
  if (independent.length === 0) {
    return "supported_practice";
  }
  const guidedIds = new Set(graded.filter((o) => o.practice === "guided").map((o) => o.stepId));
  const targetScoredSteps = args.lessonSteps.filter(
    (st) =>
      (st.objectiveRole ?? "target") === "target" &&
      !guidedIds.has(st.id) &&
      (st.kind === "mcq" ||
        st.kind === "guided" ||
        st.kind === "order" ||
        st.kind === "speak" ||
        st.kind === "exit" ||
        st.kind === "manipulate"),
  );
  const unaidedCorrect = independent.filter(
    (o) => o.result === "correct" && (o.hintsUsed ?? 0) === 0,
  ).length;
  const hasSupportOrHint = independent.some(
    (o) => o.result === "support" || (o.hintsUsed ?? 0) > 0,
  );
  if (unaidedCorrect === 0 && hasSupportOrHint) {
    return "supported_practice";
  }
  if (unaidedCorrect === 0) {
    return "progress";
  }
  const fullCheckCompleted =
    targetScoredSteps.length > 0 && independent.length >= targetScoredSteps.length;
  const hasQualifyingCheck =
    targetScoredSteps.some((st) => Boolean(st.isCheck) || st.kind === "exit") ||
    targetScoredSteps.length >= 2 ||
    args.masteryTo >= WEB_MASTERY_CRITERION;
  const criterionMet =
    fullCheckCompleted &&
    hasQualifyingCheck &&
    !hasSupportOrHint &&
    unaidedCorrect / independent.length >= 0.8;

  if (criterionMet) {
    if (args.masteryFrom >= WEB_MASTERY_CRITERION) {
      return "retained_learning";
    }
    return "mastered";
  }
  if (hasSupportOrHint) {
    return "supported_practice";
  }
  return "progress";
}

export async function POST(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const row = await getShellSession(db, sessionId);
    if (!row) return fail("NOT_FOUND", "Session not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    if (!shellOf(row)) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);

    const now = new Date();
    const claimed = await withLockedShell(db, sessionId, async (tx, locked) => {
      const shell = locked ? shellOf(locked) : null;
      if (!locked || !shell) return null;
      const alreadyCompleted = locked.status === "completed";
      const completedInstant = locked.completedAt ?? now;
      const state = tickClock(
        shell.state.completedAt
          ? shell.state
          : { ...shell.state, completedAt: completedInstant.toISOString() },
        completedInstant,
      );
      if (!alreadyCompleted) {
        await saveShell(tx, sessionId, { ...shell, state }, { status: "completed", completedAt: completedInstant });
      }
      return {
        shellData: shell,
        state,
        alreadyCompleted,
        completedAt: completedInstant,
        taskOccurrenceId:
          locked.taskOccurrenceId ??
          ((locked.sessionData as { taskOccurrenceId?: string | null } | null)?.taskOccurrenceId ?? null),
      };
    });
    if (!claimed) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    const { shellData, state, alreadyCompleted, completedAt, taskOccurrenceId } = claimed;

    try {
      await completeBrowserFocusSessionsForLesson(db, {
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        sessionRef: sessionId,
        actor: auth.actor,
      });
    } catch {
      // Focus settlement is non-fatal to lesson completion.
    }

    const mode = row.mode === "homework" ? "homework" : "lesson";
    const shellDef = getTutorShell(mode === "homework" ? "homework" : row.tutorSlug)!;
    const identityShell: TutorShellDefinition =
      mode === "homework"
        ? {
            ...shellDef,
            name: getTutorShell(row.tutorSlug)!.name,
            slug: row.tutorSlug as TutorShellDefinition["slug"],
          }
        : shellDef;

    const built = buildSessionSummary({
      learnerId: row.learnerId,
      learnerName: await learnerName(db, row.tenantId, row.learnerId),
      shell: identityShell,
      lesson: shellData.lesson,
      state,
      renderProfile: shellData.renderProfile,
      now: completedAt,
      completed: true,
      templateId: shellData.templateId,
    });
    const summary = {
      ...built,
      contentSource: "authored" as const,
      generationMode: "authored_only" as const,
    };

    const cleanPart = (v: string) => v.replace(/:/g, "_");
    const completionId = deriveCompletionId(
      cleanPart(row.tenantId),
      cleanPart(row.learnerId),
      cleanPart(sessionId),
    );

    const accessCtx = (row.sessionData as { accessContext?: { constructEffect?: string; source?: string } } | null)
      ?.accessContext;
    const accommodationTreatment: AccommodationTreatment =
      accessCtx?.constructEffect === "practice_or_assisted"
        ? "construct_altering"
        : accessCtx?.source && accessCtx.source !== "default"
          ? "construct_preserving"
          : "none";

    let masteryFrom = summary.masteryFrom;
    let masteryTo = summary.masteryTo;
    const evidenceAuthority = (shellData.lesson as { evidenceAuthority?: string }).evidenceAuthority;
    let persistedEvidenceOutcome: GovernedEvidenceOutcome | null = null;

    if (alreadyCompleted) {
      const [storedSummary] = await db
        .select({ summary: s.webLessonShellSummaries.summary })
        .from(s.webLessonShellSummaries)
        .where(eq(s.webLessonShellSummaries.sessionId, sessionId))
        .limit(1);
      const savedOutcome = (storedSummary?.summary as { governedEvidenceOutcome?: GovernedEvidenceOutcome } | undefined)
        ?.governedEvidenceOutcome;
      if (savedOutcome) {
        persistedEvidenceOutcome = savedOutcome;
      }
    } else {
      let fold: Awaited<ReturnType<typeof foldShellMasteryIntoBrain>> = null;
      const isPracticeOnlyCompletion =
        mode === "homework" ||
        evidenceAuthority === "practice_only" ||
        evidenceAuthority === "participation_only" ||
        accommodationTreatment === "construct_altering";
      if (!isPracticeOnlyCompletion) {
        try {
          fold = await foldShellMasteryIntoBrain(db, {
            tenantId: row.tenantId,
            learnerId: row.learnerId,
            subject: row.subject,
            skillCode: shellData.lesson.skillCode,
            sessionId,
            state,
          });
          if (fold) {
            masteryFrom = Math.round(fold.before * 100);
            masteryTo = Math.round(fold.after * 100);
          }
        } catch {
          /* mastery fold is non-fatal — the summary is still the durable evidence */
        }
      }

      persistedEvidenceOutcome = deriveWebCompletionOutcome({
        mode,
        scoringMode: shellDef.scoringMode,
        evidenceAuthority,
        lessonSteps: shellData.lesson.steps as Array<{
          id: string;
          kind?: string;
          isCheck?: boolean;
          objectiveRole?: string;
        }>,
        state,
        masteryFrom,
        masteryTo,
        accommodationTreatment,
      });

      // G2: Settle bound Today task occurrence (either by taskOccurrenceId or launchedSessionId).
      await db
        .update(s.webAdaptiveTaskOccurrences)
        .set({
          state: "completed",
          launchedSessionId: sessionId,
          completionId,
          completedAt,
          updatedAt: completedAt,
        })
        .where(
          and(
            eq(s.webAdaptiveTaskOccurrences.tenantId, row.tenantId),
            eq(s.webAdaptiveTaskOccurrences.learnerId, row.learnerId),
            shellData.todayBinding
              ? and(eq(s.webAdaptiveTaskOccurrences.id, shellData.todayBinding.taskOccurrenceId), eq(s.webAdaptiveTaskOccurrences.launchedSessionId, sessionId))
              : taskOccurrenceId
              ? or(
                  eq(s.webAdaptiveTaskOccurrences.id, taskOccurrenceId),
                  eq(s.webAdaptiveTaskOccurrences.launchedSessionId, sessionId),
                )
              : eq(s.webAdaptiveTaskOccurrences.launchedSessionId, sessionId),
          ),
        );

      await db
        .insert(s.webLessonShellSummaries)
        .values({
          tenantId: row.tenantId,
          sessionId,
          learnerId: row.learnerId,
          tutorSlug: row.tutorSlug,
          subject: row.subject,
          skillCode: shellData.lesson.skillCode,
          summary: {
            ...summary,
            governedEvidenceOutcome: persistedEvidenceOutcome,
          } as unknown as Record<string, unknown>,
        })
        .onConflictDoNothing();

      await logShellEvent(db, {
        sessionId,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        tutorSlug: row.tutorSlug,
        eventType: "lesson_completed",
        payload: {
          completionId,
          ...(taskOccurrenceId ? { taskOccurrenceId } : {}),
          stars: state.stars,
          hintsUsed: state.hintsUsed,
          breaks: state.breaks,
          masteryFrom,
          masteryTo,
        },
      });

      await appendAudit(db, {
        tenantId: row.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "lesson_shell_completed",
        resource: `lesson-shell/${sessionId}`,
        subjectId: row.learnerId,
        details: {
          completionId,
          ...(taskOccurrenceId ? { taskOccurrenceId } : {}),
          tutorSlug: row.tutorSlug,
          subject: row.subject,
          skillCode: shellData.lesson.skillCode,
          stars: state.stars,
          masteryFold: fold,
        },
      });
    }

    const evidenceOutcome =
      persistedEvidenceOutcome ??
      deriveWebCompletionOutcome({
        mode,
        scoringMode: shellDef.scoringMode,
        evidenceAuthority,
        lessonSteps: shellData.lesson.steps as Array<{
          id: string;
          kind?: string;
          isCheck?: boolean;
          objectiveRole?: string;
        }>,
        state,
        masteryFrom,
        masteryTo,
        accommodationTreatment,
      });

    const completionReceiptV2 = CompletionReceiptV2Schema.parse({
      schemaVersion: 2,
      completionId,
      sessionId,
      taskOccurrenceId: taskOccurrenceId ?? null,
      completedAt: completedAt.toISOString(),
      masteryStatus: mapEvidenceOutcomeToV1MasteryStatus(evidenceOutcome),
      evidenceOutcome,
      objectiveId: shellData.lesson.skillCode || null,
      graphSkillId: shellData.lesson.skillCode || null,
      accommodationTreatment,
      policyVersion: "g3-completion-v2",
      sourceVersion: `v${shellData.lessonVersion ?? 1}`,
      effortEligible: true,
      masteryCardEligible: evidenceOutcome === "mastered",
    });
    const completionReceipt = projectCompletionReceiptV2ToV1(completionReceiptV2);

    return ok({
      sessionId,
      status: "COMPLETED",
      summary,
      settlement: "settlement-pending" as const,
      completionReceipt,
      completionReceiptV2,
    });
  });
}
