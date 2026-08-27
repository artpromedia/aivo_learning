/**
 * GET /api/care/adaptive/learners/:learnerId/overview — the care-team scoped
 * learning overview (design_handoff_aivo_day_one_intelligence
 * CARE-OVERVIEW-01; data contract "## Care team").
 *
 * Scope: caregiver / therapist only, and ONLY for learners the actor holds an
 * authorized relationship with — the same `assertCanReadLearner` seam every
 * learner-record service uses (guardianIds / IEP-service caseload), applied
 * inside the projection so the rule is tested where it lives. Existence stays
 * hidden: an off-relationship learner answers 403 with no detail.
 *
 * Payload: aggregate learner-safe facts derived from REAL local data
 * (web_retention_checks, web_adaptive_daily_plans, web_lesson_shell_sessions)
 * wrapped in the adaptive SourceEnvelope inside the house Result transport.
 * No prompts, no choices, no raw responses. Reads are audited.
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { appendAudit } from "@/server/core/audit";
import { readCareAdaptiveOverview } from "@/server/services/adaptive-care/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();
    const read = await readCareAdaptiveOverview(db, auth.actor, learnerId, new Date());
    if (!read.ok) {
      return read.reason === "not-care-role"
        ? fail("FORBIDDEN", "The adaptive overview is a care-team surface", 403)
        : fail("FORBIDDEN", "No access to this learner", 403);
    }
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_care_adaptive_overview",
      resource: `care/adaptive/${learnerId}/overview`,
      subjectId: learnerId,
      details: { relationship: read.overview.relationship },
    });
    return ok({ state: "live", data: read.overview, asOf: read.overview.asOf });
  });
}
