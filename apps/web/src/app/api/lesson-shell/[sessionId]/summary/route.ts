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
import { projectSummaryForAudience, summaryAudienceForRole } from "@aivo/lesson-shell/server";
import { canonicalizeSubject } from "@aivo/aivo-intelligence-contracts";
import { authorizeLearnerRead, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import * as s from "@/server/db/schema";
import { and, eq } from "drizzle-orm";
import { reviewedSkills } from "@/server/services/adaptive-plan/reviewed-skills";
import { normalizeTodaySkillToken } from "@/server/services/adaptive-plan/today-skill-token";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const [row] = await db
      .select()
      .from(s.webLessonShellSummaries)
      .where(and(eq(s.webLessonShellSummaries.sessionId, sessionId),
        auth.actor.role === "learner" ? eq(s.webLessonShellSummaries.tenantId, auth.actor.tenantId) : undefined));
    if (!row) return fail("NOT_FOUND", "Summary not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, row.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const audience = summaryAudienceForRole(auth.actor.role);
    const summary = projectSummaryForAudience(row.summary, audience);
    if (auth.actor.role !== "learner") return ok({ sessionId, summary, createdAt: row.createdAt, audience });
    const skillProgress = row.subject ? await reviewedSkills(db, {
      tenantId: row.tenantId, learnerId: row.learnerId, tutorSlug: row.tutorSlug, sessionId, subject: row.subject,
    }) : [];
    const subject = canonicalizeSubject(row.subject);
    const skillId = normalizeTodaySkillToken(row.skillCode);
    const outcome = (row.summary as { governedEvidenceOutcome?: unknown } | null)?.governedEvidenceOutcome;
    const state = outcome === "mastered" ? "demonstrated"
      : outcome === "supported_practice" || outcome === "progress" ? "emerging"
        : outcome === "participation_only" ? "practised" : null;
    if (subject && skillId && state && !skillProgress.some((skill) => skill.subject === subject && skill.skillId === skillId)) {
      skillProgress.push({ subject, skillId, label: null, state });
    }
    return ok({ sessionId, summary, createdAt: row.createdAt, audience, skillProgress });
  });
}
