import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learnerAssessments } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { deriveBrainProfile, type BrainStateInput } from "@/server/services/brain/derive-profile";
import { newestBrainState } from "@/server/services/brain/governing";
import { brainReviewRevision } from "@/server/services/brain/clone";
import { brainCanonicalWritesEnabled, canonicalParentBrainReview, CanonicalBrainWriteError } from "@/server/services/brain/canonicalWrites";
import type { BrainProfile } from "@/lib/contracts/types";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function labels(value: unknown, property?: string): string[] {
  if (!Array.isArray(value)) return [];
  return value.flatMap((entry: unknown) => {
    const candidate = property && entry && typeof entry === "object"
      ? (entry as Record<string, unknown>)[property] : entry;
    const values = Array.isArray(candidate) ? candidate : [candidate];
    return values.filter((item): item is string => typeof item === "string" && !!item.trim());
  });
}

/**
 * GET /api/brain/:learnerId/profile — the learner's BrainProfile, derived from
 * their brain_states row (when an AI-built brain exists) and their saved parent
 * assessment. This makes onboarding's Brain Review render a real, learner-
 * specific profile for a brand-new web-DB learner instead of erroring on a
 * service that hasn't built a brain yet.
 */
export async function GET(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const parentReview = new URL(req.url).searchParams.get("parentReview") === "1";
    if (parentReview && auth.actor.role !== "parent") return fail("FORBIDDEN", "Parent access required", 403);
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const canonical = parentReview && brainCanonicalWritesEnabled();
    const brain = canonical ? null : await newestBrainState(db, auth.actor.tenantId, learnerId);
    let revision = brain ? brainReviewRevision(brain) : null;
    let visualIdentity: BrainProfile["visualIdentity"];
    let interests: string[] = [];
    let brainState: BrainStateInput | null = brain
      ? {
          functioningLevel: brain.functioningLevel,
          masteryLevels: brain.masteryLevels as Record<string, unknown>,
          accommodations: parentReview ? labels(brain.accommodations, "accommodation") : brain.accommodations,
          activeTutors: brain.activeTutors,
          sensoryProfile: brain.sensoryProfile as BrainStateInput["sensoryProfile"],
          approvalStatus: brain.approvalStatus,
        }
      : null;
    if (canonical) {
      try {
        const review = await canonicalParentBrainReview(learnerId, auth.actor.tenantId);
        const row = review.row;
        revision = review.revision;
        const sensory = row.sensory_profile as { pattern?: unknown; sensitivities?: unknown } | null;
        brainState = {
          masteryLevels: row.mastery_levels as BrainStateInput["masteryLevels"],
          accommodations: labels(row.active_accommodations, "accommodation"),
          activeTutors: row.active_tutors,
          sensoryProfile: {
            ...(typeof sensory?.pattern === "string" ? { pattern: sensory.pattern } : {}),
            sensitivities: labels(sensory?.sensitivities, "value"),
          },
          approvalStatus: row.approval_status === null ? "pending_parent_review" : row.approval_status as BrainStateInput["approvalStatus"],
        };
        interests = labels((row.functioning_level_profile as { interests?: unknown } | null)?.interests, "label");
        const visual = row.visual_identity as BrainProfile["visualIdentity"];
        if (visual && typeof visual.primaryHue === "string" && Array.isArray(visual.secondaryHues)) visualIdentity = visual;
      } catch (error) {
        if (!(error instanceof CanonicalBrainWriteError) || error.status !== 404) {
          if (error instanceof CanonicalBrainWriteError && (error.status === 401 || error.status === 403)) {
            return fail("FORBIDDEN", "No access to this learner", 403);
          }
          return fail("BRAIN_REVIEW_UNAVAILABLE", "The current brain profile could not be loaded", 503);
        }
      }
    }

    if (parentReview && revision && brainState) {
      // Review the fields carried by this revision. A newer parent assessment
      // can be shown as draft evidence once a new version has been built.
      const profile = deriveBrainProfile(learnerId, { brainState });
      return ok({
        ...profile,
        ...(visualIdentity ? { visualIdentity } : {}),
        ...(brainState.approvalStatus === "amended" ? { status: "approved" } : {}),
        motivators: interests,
        superpowers: interests,
        supportAreas: profile.supports,
        evidence: profile.evidence ? { ...profile.evidence, interestsReported: interests.length > 0 } : undefined,
        reviewRevision: revision,
        reviewStatus: brainState.approvalStatus ?? null,
      });
    }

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
    const profile = deriveBrainProfile(learnerId, { answers, brainState });
    return ok(parentReview ? { ...profile, reviewRevision: null, reviewStatus: null } : profile);
  });
}
