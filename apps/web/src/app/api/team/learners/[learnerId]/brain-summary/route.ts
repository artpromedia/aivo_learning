import { and, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learnerAssessments, learners, iepProfiles } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import { isTeachReadyBrain, newestBrainState } from "@/server/services/brain/governing";
import { deriveBrainProfile } from "@/server/services/brain/derive-profile";
import { getReadingMasteryRecheck } from "@/server/services/special-needs/recheck";
import {
  classifySupport,
  learnerLabel,
  profileToDecisions,
  type CloneStatus,
  type Decision,
  type ProfileCategory,
  type TeamBrainInsight,
  type TeamBrainSummary,
  type TeamRole,
} from "@/lib/brain-clone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Categories each role's projection may carry (design doc 04 access table). */
const ROLE_CATEGORIES: Record<TeamRole, ProfileCategory[]> = {
  teacher: [
    "strengths",
    "interests",
    "academic_starting_points",
    "communication",
    "accessibility",
    "sensory_support",
    "attention_pacing",
    "accommodations",
    "motivation",
    "tutor_strategies",
    "curriculum_context",
  ],
  therapist: ["communication", "sensory_support", "attention_pacing", "accessibility"],
  caregiver: ["communication", "sensory_support", "attention_pacing", "accessibility", "strengths", "interests"],
};

function toInsight(d: Decision): TeamBrainInsight {
  return {
    id: d.id,
    category: d.category,
    title: d.title,
    note: d.summary,
    confidence: d.provenance.confidence,
    sources: d.provenance.sources.map((s) => s.source),
    open: d.provenance.needsMoreEvidence || undefined,
  };
}

function statusFor(approvalStatus: string): CloneStatus {
  if (approvalStatus === "approved") return "approved";
  if (approvalStatus === "amended") return "amended";
  return "review_required";
}

/**
 * GET /api/team/learners/:learnerId/brain-summary — role-scoped Learning Brain projection
 * (wire BC-08). Filtering happens HERE, server-side, per the doc 04 access table: the projection
 * role is the AUTHENTICATED actor's role (never a client parameter), teachers/therapists reach
 * only their caseload (assertCanReadLearner), and raw parent narrative / assessment answers never
 * leave the server — only the derived instructional decisions. Reads are audited.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const role = auth.actor.role;
    if (role !== "teacher" && role !== "therapist" && role !== "caregiver") {
      return fail("FORBIDDEN", "Team Learning Brain summaries are for team roles", 403);
    }
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const [learner] = await db
      .select({ firstName: learners.firstName })
      .from(learners)
      .where(and(eq(learners.tenantId, auth.actor.tenantId), eq(learners.id, learnerId)))
      .limit(1);
    // THE row the lesson-shell teach gate decides on (the shared governing
    // selection: newest version, deterministic order). An arbitrary row (no
    // ORDER BY, no approval filter) could put a stale or in-review clone
    // beside the governing care-team placement summary on the same page.
    const brain = await newestBrainState(db, auth.actor.tenantId, learnerId);
    if (!learner || !brain) return ok(null); // no clone built yet — honest empty
    if (!isTeachReadyBrain(brain)) {
      // The newest clone is not teach-ready: nothing governs (the teach gate
      // refuses it, and an older approved row is not what the gate teaches
      // from). Say so as a typed state carrying NO content of that clone and
      // no revision number (contract §7: one page never shows two
      // revisions) — and say WHY: waiting for the family's review
      // (pending_parent_review), or not in use (declined: the family has
      // already reviewed it; never "awaiting the family").
      const inReview: TeamBrainSummary = {
        learnerId,
        role,
        learnerLabel: learnerLabel(learner.firstName),
        status: "review_required",
        reviewState: brain.approvalStatus === "pending_parent_review" ? "awaiting_family_review" : "not_in_use",
        strengths: [],
        supports: [],
        focus: [],
      };
      await appendAudit(db, {
        tenantId: auth.actor.tenantId,
        actorId: auth.actor.id,
        actorRole: auth.actor.role,
        action: "view_team_brain_summary",
        resource: `team/${learnerId}/brain-summary`,
        subjectId: learnerId,
        details: { role, status: inReview.status, reviewState: inReview.reviewState },
      });
      return ok(inReview);
    }

    const [parentAssessment] = await db
      .select({ responses: learnerAssessments.responses })
      .from(learnerAssessments)
      .where(and(eq(learnerAssessments.learnerId, learnerId), eq(learnerAssessments.respondentRole, "parent")))
      .limit(1);
    const [iep] = await db
      .select({ id: iepProfiles.id })
      .from(iepProfiles)
      .where(and(eq(iepProfiles.tenantId, auth.actor.tenantId), eq(iepProfiles.learnerId, learnerId)))
      .limit(1);

    const profile = deriveBrainProfile(learnerId, {
      answers: parentAssessment?.responses as Record<string, unknown> | undefined,
      brainState: {
        functioningLevel: brain.functioningLevel,
        masteryLevels: brain.masteryLevels as Record<string, unknown>,
        accommodations: brain.accommodations,
        activeTutors: brain.activeTutors,
        sensoryProfile: brain.sensoryProfile as { pattern?: string; sensitivities?: string[] } | null,
        approvalStatus: brain.approvalStatus,
      },
    });

    // Same honest adapter the parent surface uses, then the role filter applied server-side.
    const allowed = new Set(ROLE_CATEGORIES[role]);
    const decisions = profileToDecisions(profile, { hasIep: Boolean(iep) }).filter((d) => allowed.has(d.category));

    const strengths = decisions.filter((d) => d.category === "strengths" || d.category === "interests");
    const focusCategories: ProfileCategory[] =
      role === "teacher"
        ? ["academic_starting_points", "tutor_strategies", "motivation"]
        : ["communication", "sensory_support", "attention_pacing", "accessibility"];
    const focus = decisions.filter((d) => focusCategories.includes(d.category));

    const regulationSupports = profile.supports.filter((sup) =>
      ["sensory_support", "attention_pacing"].includes(classifySupport(sup)),
    );
    const communicationSupports = profile.supports.filter((sup) => classifySupport(sup) === "communication");

    const readingMasteryRecheck = await getReadingMasteryRecheck(db, auth.actor.tenantId, learnerId);
    const pendingRecheck = readingMasteryRecheck?.status === "pending" ? readingMasteryRecheck : undefined;

    const summary: TeamBrainSummary = {
      learnerId,
      role,
      learnerLabel: learnerLabel(learner.firstName),
      status: statusFor(brain.approvalStatus),
      revision: brain.version,
      approvedAt:
        brain.approvalStatus === "approved" || brain.approvalStatus === "amended"
          ? (brain.updatedAt instanceof Date ? brain.updatedAt.toISOString() : undefined)
          : undefined,
      strengths: role === "teacher" ? strengths.map(toInsight) : [],
      supports: profile.supports.map((label) => ({ label })),
      focus: focus.map(toInsight),
      ...(role !== "teacher"
        ? {
            stats: {
              sensoryPattern: profile.sensory.pattern || undefined,
              regulationSupports: regulationSupports.length ? regulationSupports.join(", ") : undefined,
              communicationMode: communicationSupports.length ? communicationSupports.join(", ") : undefined,
            },
          }
        : {}),
      ...(pendingRecheck ? { readingMasteryRecheck: pendingRecheck } : {}),
    };

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_team_brain_summary",
      resource: `team/${learnerId}/brain-summary`,
      subjectId: learnerId,
      details: { role },
    });
    return ok(summary);
  });
}
