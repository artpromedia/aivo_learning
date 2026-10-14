import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * POST /api/lesson-shell/:sessionId/pause — save a resumable partial session
 * (7-day window). Mirrors learning-svc's pause route.
 */
import { pauseForExit, RESUME_WINDOW_DAYS } from "@aivo/lesson-shell";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, logShellEvent, saveShell, shellOf, withLockedShell } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    assertLocalLessonRuntime();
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

    // C04: paused from the locked row, in one transaction — an answer that
    // commits meanwhile is exactly what the saved (resumable) session keeps.
    const paused = await withLockedShell(db, sessionId, async (tx, locked) => {
      const shellData = locked ? shellOf(locked) : null;
      if (!locked || !shellData) return null;
      const state = pauseForExit(shellData.state, new Date());
      await saveShell(tx, sessionId, { ...shellData, state });
      return state;
    });
    if (!paused) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    const state = paused;
    await logShellEvent(db, {
      sessionId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      tutorSlug: row.tutorSlug,
      eventType: "lesson_paused",
      payload: { stepIndex: state.stepIndex },
    });
    return ok({
      accepted: true,
      resumableUntil: new Date(Date.parse(state.startedAt) + RESUME_WINDOW_DAYS * 24 * 60 * 60 * 1000).toISOString(),
    });
  });
}
