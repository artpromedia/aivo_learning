import { assertLocalLessonRuntime } from "@/server/services/lesson-shell/local-runtime";
/**
 * GET /api/lesson-shell/summaries/:learnerId — recent session summaries for a
 * learner (parent / teacher / caregiver / therapist dashboards). Same
 * progress:read + learner-access scoping as the single-summary read; mirrors
 * learning-svc's list shape.
 *
 * Spec 4: rows are trimmed SERVER-SIDE per audience with the same shared
 * projection as the single-summary read (parent/caregiver full; teacher
 * allowlist; therapist gentle; district aggregate-safe — no learner name).
 */
import { projectSummaryForAudience, summaryAudienceForRole } from "@aivo/lesson-shell";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import * as s from "@/server/db/schema";
import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    assertLocalLessonRuntime();
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const rows = await db
      .select()
      .from(s.webLessonShellSummaries)
      .where(and(eq(s.webLessonShellSummaries.tenantId, auth.actor.tenantId), eq(s.webLessonShellSummaries.learnerId, learnerId)))
      .orderBy(desc(s.webLessonShellSummaries.createdAt))
      .limit(20);
    const audience = summaryAudienceForRole(auth.actor.role);
    return ok(
      rows.map((r) => ({
        sessionId: r.sessionId,
        tutorSlug: r.tutorSlug,
        subject: r.subject,
        summary: projectSummaryForAudience(r.summary, audience),
        createdAt: r.createdAt,
      })),
    );
  });
}
