/**
 * GET /api/learner/mission?learnerId= returns the learner's ONE next thing (D2 & G1).
 *
 * G1 invariant: when Discovery placement is required (`activeLearningPermitted === false`),
 * mission withholds graded lesson/tutor starts that require missing placement and
 * exposes the learner-safe `discovery` projection alongside `mission` so clients
 * never launch a graded lesson before placement completes.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { and, desc, eq } from "drizzle-orm";
import { isResumable } from "@aivo/lesson-shell/server";
import * as s from "@/server/db/schema";
import { shellOf } from "@/server/services/lesson-shell/store";
import { resolveDiscoveryForToday } from "@/server/services/adaptive-plan/discoveryReadiness";
import {
  deriveMission,
  estimatedMinutesRemainingFor,
  type MissionResumeEvidence,
} from "@/server/services/lesson-shell/mission";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const RESUME_CANDIDATE_LIMIT = 5;

export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const learnerId = new URL(req.url).searchParams.get("learnerId");
    if (!learnerId) return fail("VALIDATION", "learnerId is required", 400);
    const db = await getDb();

    if (auth.actor.role === "learner") {
      if (auth.actor.id !== learnerId) return fail("NOT_FOUND", "Learner not found", 404);
    } else if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("NOT_FOUND", "Learner not found", 404);
    }

    const now = new Date();
    const [learnerRow] = await db
      .select({ grade: s.learners.grade })
      .from(s.learners)
      .where(and(eq(s.learners.tenantId, auth.actor.tenantId), eq(s.learners.id, learnerId)))
      .limit(1);

    const discovery = await resolveDiscoveryForToday(db, {
      tenantId: auth.actor.tenantId,
      learnerId,
      grade: learnerRow?.grade ?? null,
      now,
    });

    if (!discovery.activeLearningPermitted) {
      const heldMission = deriveMission(
        {
          resume: null,
          due: null,
          recommendationReasonCode: null,
          lastTutorSlug: null,
        },
        now,
      );
      const res = ok({
        mission: heldMission,
        breakMode: null,
        discovery: discovery.projection,
      });
      res.headers.set("Cache-Control", "private, no-store, max-age=0");
      return res;
    }

    const tenantScope = and(
      eq(s.webLessonShellSessions.tenantId, auth.actor.tenantId),
      eq(s.webLessonShellSessions.learnerId, learnerId),
    );

    const candidates = await db
      .select()
      .from(s.webLessonShellSessions)
      .where(and(tenantScope, eq(s.webLessonShellSessions.status, "in_progress")))
      .orderBy(desc(s.webLessonShellSessions.startedAt))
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
        lastActivityAt:
          shell.state.pausedAt ?? shell.state.clockAt ?? shell.state.startedAt ?? null,
        estimatedMinutesRemaining: estimatedMinutesRemainingFor(shell.lesson, shell.state.stepIndex),
      };
      break;
    }

    const [latest] = await db
      .select({ tutorSlug: s.webLessonShellSessions.tutorSlug })
      .from(s.webLessonShellSessions)
      .where(tenantScope)
      .orderBy(desc(s.webLessonShellSessions.startedAt))
      .limit(1);

    const mission = deriveMission(
      {
        resume,
        due: null,
        recommendationReasonCode: null,
        lastTutorSlug: latest?.tutorSlug || null,
      },
      now,
    );
    const res = ok({ mission, breakMode: null, discovery: discovery.projection });
    res.headers.set("Cache-Control", "private, no-store, max-age=0");
    return res;
  });
}
