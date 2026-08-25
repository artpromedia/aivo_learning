/**
 * GET /api/learner/lesson-runs/:learnerId — web-local lesson-run history.
 *
 * The self-contained-topology counterpart of family-svc's lesson-runs read:
 * projects REAL rows from the local lesson-shell session store
 * (web_lesson_shell_sessions, mode=lesson) into the LessonRun shape the home
 * mission resolver consumes. Without this, the redesigned home could never
 * show its resume/continue mission locally even though a real paused session
 * exists (Aivo redesign W1; F-10 local-fallback pattern — real local source,
 * never a fixture).
 *
 * Scope: F-15 — a learner reads only their own history; adults need
 * progress:read plus a guardian/tenant relationship (assertCanReadLearner).
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { and, desc, eq } from "drizzle-orm";
import { webLessonShellSessions } from "@/server/db/schema";
import { shellOf } from "@/server/services/lesson-shell/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();

    if (auth.actor.role === "learner") {
      // F-15: own history only; existence stays hidden.
      if (auth.actor.id !== learnerId) return fail("NOT_FOUND", "Learner not found", 404);
    } else if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("NOT_FOUND", "Learner not found", 404);
    }

    const rows = await db
      .select()
      .from(webLessonShellSessions)
      .where(and(
        eq(webLessonShellSessions.tenantId, auth.actor.tenantId),
        eq(webLessonShellSessions.learnerId, learnerId),
        eq(webLessonShellSessions.mode, "lesson"),
      ))
      .orderBy(desc(webLessonShellSessions.startedAt))
      .limit(50);

    const runs = rows
      .filter((row) => row.status === "in_progress" || row.status === "completed")
      .map((row) => ({
        id: row.id,
        learnerId,
        tutorId: row.tutorSlug,
        subject: row.subject.toLowerCase(),
        title: shellOf(row)?.lesson.title ?? row.subject,
        status: row.status as "in_progress" | "completed",
        startedAt: row.startedAt?.toISOString(),
        completedAt: row.completedAt?.toISOString() ?? undefined,
      }));
    return ok(runs);
  });
}
