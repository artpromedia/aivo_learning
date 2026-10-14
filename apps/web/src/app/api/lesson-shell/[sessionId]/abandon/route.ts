import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * POST /api/lesson-shell/:sessionId/abandon — archive a partial session.
 * Mirrors learning-svc's abandon route.
 */
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, logShellEvent } from "@/server/services/lesson-shell/store";
import * as s from "@/server/db/schema";
import { eq } from "drizzle-orm";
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
    await db
      .update(s.webLessonShellSessions)
      .set({ status: "abandoned", updatedAt: new Date() })
      .where(eq(s.webLessonShellSessions.id, sessionId));
    await logShellEvent(db, {
      sessionId,
      tenantId: row.tenantId,
      learnerId: row.learnerId,
      tutorSlug: row.tutorSlug,
      eventType: "lesson_abandoned",
      payload: {},
    });
    return ok({ accepted: true });
  });
}
