import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { brainStates, learnerAssessments } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { deriveBrainProfile } from "@/server/services/brain/derive-profile";
import { getReadingMasteryRecheck } from "@/server/services/special-needs/recheck";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/brain/:learnerId/profile — the learner's BrainProfile, derived from
 * their brain_states row (when an AI-built brain exists) and their saved parent
 * assessment. This makes onboarding's Brain Review render a real, learner-
 * specific profile for a brand-new web-DB learner instead of erroring on a
 * service that hasn't built a brain yet.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const [brain] = await db
      .select()
      .from(brainStates)
      .where(and(eq(brainStates.tenantId, auth.actor.tenantId), eq(brainStates.learnerId, learnerId)))
      .limit(1);

    // Prefer the parent's assessment; fall back to any respondent's.
    const [parentAssessment] = await db
      .select({ responses: learnerAssessments.responses })
      .from(learnerAssessments)
      .where(and(eq(learnerAssessments.learnerId, learnerId), eq(learnerAssessments.respondentRole, "parent")))
      .limit(1);
    const [anyAssessment] = parentAssessment
      ? [parentAssessment]
      : await db
          .select({ responses: learnerAssessments.responses })
          .from(learnerAssessments)
          .where(eq(learnerAssessments.learnerId, learnerId))
          .limit(1);

    const answers = (parentAssessment ?? anyAssessment)?.responses as Record<string, unknown> | undefined;
    const profile = deriveBrainProfile(learnerId, {
      answers,
      brainState: brain
        ? {
            functioningLevel: brain.functioningLevel,
            masteryLevels: brain.masteryLevels as Record<string, unknown>,
            accommodations: brain.accommodations,
            activeTutors: brain.activeTutors,
            sensoryProfile: brain.sensoryProfile as { pattern?: string; sensitivities?: string[] } | null,
            approvalStatus: brain.approvalStatus,
          }
        : null,
    });
    const readingMasteryRecheck =
      auth.actor.role === "learner"
        ? undefined
        : await getReadingMasteryRecheck(db, auth.actor.tenantId, learnerId);
    return ok(
      readingMasteryRecheck?.status === "pending"
        ? { ...profile, readingMasteryRecheck }
        : profile,
    );
  });
}
