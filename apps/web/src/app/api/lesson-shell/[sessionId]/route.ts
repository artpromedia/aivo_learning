import { enterpriseFeatureFlags } from "@aivo/feature-flags";
/**
 * GET /api/lesson-shell/:sessionId — fetch a lesson-shell session (script +
 * durable state). Mirrors learning-svc's session read shape.
 */
import { learnerProjectors } from "@aivo/lesson-shell/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getShellSession, pickShellState, shellOf } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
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
    const shellData = shellOf(row);
    if (!shellData) return fail("not_a_lesson_shell_session", "Not a lesson-shell session", 409);
    return ok({
      sessionId: row.id,
      status: row.status,
      tutorSlug: row.tutorSlug,
      mode: row.mode,
      // Learner-facing read: the stored copy keeps its keys, the wire never does
      // (A06); reducedChoices subsets travel only under that render flag (C03).
      lesson: learnerProjectors(enterpriseFeatureFlags.learnerExperienceV2).lesson(shellData.lesson, shellData.renderProfile),
      renderProfile: shellData.renderProfile,
      stepIndex: shellData.state.stepIndex,
      shellState: pickShellState(shellData.state),
      startedAt: row.startedAt?.toISOString() ?? null,
      completedAt: row.completedAt?.toISOString() ?? null,
    });
  });
}
