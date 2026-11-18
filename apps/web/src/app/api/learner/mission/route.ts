/**
 * GET /api/learner/mission?learnerId= returns the learner's ONE next thing (D2).
 *
 * The in-process mirror of learning-svc's
 * GET /api/learning/learners/:learnerId/mission, reached by the client's
 * dual() transport when learning-svc is unconfigured/unreachable (the
 * self-contained PGlite topology, local dev, e2e). Same MissionDTO shape,
 * same derivation (server/services/lesson-shell/mission.ts), and different
 * evidence stores, exactly like every other lesson-shell mirror.
 *
 * What this topology can prove, and what it therefore answers:
 *  - a resumable run  → web_lesson_shell_sessions + the SAME isResumable
 *                       predicate prepare uses, so the card can never offer a
 *                       resume prepare would decline;
 *  - a tutor already worked with → the newest session row's tutor slug;
 *  - due dates        → NOTHING. There is no local teacher-assignment or
 *                       synced-classwork store, so dueAt/dueSource are null
 *                       and the homeworkFirst rung is unreachable here. A
 *                       guessed due date would be the exact fabrication D2
 *                       forbids, so the home renders no due chip instead;
 *  - a planner reason → NOTHING. The adaptive decision ledger lives in
 *                       learning-svc; recommendationReasonCode stays null.
 *
 * Scope: F-15. A learner reads only their own mission; adults need
 * progress:read plus a guardian/caseload/tenant relationship
 * (assertCanReadLearner), exactly like /api/learner/lesson-runs/:learnerId.
 * Cross-learner access 404s so existence stays hidden.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { and, desc, eq } from "drizzle-orm";
import { isResumable } from "@aivo/lesson-shell/server";
import { webLessonShellSessions } from "@/server/db/schema";
import { shellOf } from "@/server/services/lesson-shell/store";
import {
  deriveMission,
  estimatedMinutesRemainingFor,
  type MissionResumeEvidence,
} from "@/server/services/lesson-shell/mission";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** How many recent in-flight rows to test for resumability (prepare uses 5). */
const RESUME_CANDIDATE_LIMIT = 5;

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId");
    if (!learnerId) return fail("VALIDATION", "learnerId is required", 400);
    const db = await getDb();

    if (auth.actor.role === "learner") {
      // F-15: own mission only; existence stays hidden.
      if (auth.actor.id !== learnerId) return fail("NOT_FOUND", "Learner not found", 404);
    } else if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("NOT_FOUND", "Learner not found", 404);
    }

    const now = new Date();
    const tenantScope = and(
      eq(webLessonShellSessions.tenantId, auth.actor.tenantId),
      eq(webLessonShellSessions.learnerId, learnerId),
    );

    // ---- Resumable run -----------------------------------------------------
    // The same candidate shape and the same isResumable predicate the prepare
    // route uses, minus the tutor filter (the home asks across every tutor).
    const candidates = await db
      .select()
      .from(webLessonShellSessions)
      .where(and(tenantScope, eq(webLessonShellSessions.status, "in_progress")))
      .orderBy(desc(webLessonShellSessions.startedAt))
      .limit(RESUME_CANDIDATE_LIMIT);

    let resume: MissionResumeEvidence | null = null;
    for (const row of candidates) {
      const shell = shellOf(row);
      if (!shell || !isResumable(shell.state, shell.lesson, now)) continue;
      resume = {
        sessionId: row.id,
        tutorSlug: row.tutorSlug || null,
        templateId: shell.templateId || null,
        title: shell.lesson.title || null,
        currentStepIndex: shell.state.stepIndex,
        totalSteps: shell.lesson.steps.length,
        // Newest real activity mark, in the same precedence isResumable
        // anchors its 7-day window to.
        lastActivityAt: shell.state.pausedAt ?? shell.state.clockAt ?? shell.state.startedAt ?? null,
        estimatedMinutesRemaining: estimatedMinutesRemainingFor(shell.lesson, shell.state.stepIndex),
      };
      break;
    }

    // The most recent run of any status names a tutor the learner has actually
    // worked with. Absent = no history, and the mission says so by asking them
    // to choose rather than naming a tutor at random.
    const [latest] = await db
      .select({ tutorSlug: webLessonShellSessions.tutorSlug })
      .from(webLessonShellSessions)
      .where(tenantScope)
      .orderBy(desc(webLessonShellSessions.startedAt))
      .limit(1);

    const mission = deriveMission(
      {
        resume,
        // No local due store and no local decision ledger; see the header.
        due: null,
        recommendationReasonCode: null,
        lastTutorSlug: latest?.tutorSlug || null,
      },
      now,
    );
    return ok({ mission, breakMode: null });
  });
}
