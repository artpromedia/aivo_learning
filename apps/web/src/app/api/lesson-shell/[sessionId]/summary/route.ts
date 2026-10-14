import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * GET /api/lesson-shell/:sessionId/summary — the one-payload session summary
 * (adult surfaces). Gated on progress:read — parent / caregiver / teacher /
 * therapist / admin roles hold it — plus the shared learner-access scope
 * guard, so an adult only reads summaries for learners in their care.
 *
 * Spec 4: the payload is trimmed SERVER-SIDE per audience via the shared
 * pure projection (@aivo/lesson-shell projectSummaryForAudience) — the same
 * trim learning-svc applies, derived from the verified session actor's role
 * (never a query param): parent/caregiver full; teacher allowlist; therapist
 * gentle roll-up; district aggregate-safe (no learner name in the payload).
 */
import { projectSummaryForAudience, summaryAudienceForRole } from "@aivo/lesson-shell";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import * as s from "@/server/db/schema";
import { eq } from "drizzle-orm";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    assertLocalLessonRuntime();
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const [row] = await db
      .select()
      .from(s.webLessonShellSummaries)
      .where(eq(s.webLessonShellSummaries.sessionId, sessionId));
    if (!row) return fail("NOT_FOUND", "Summary not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const audience = summaryAudienceForRole(auth.actor.role);
    return ok({ sessionId, summary: projectSummaryForAudience(row.summary, audience), createdAt: row.createdAt, audience });
  });
}
