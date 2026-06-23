import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { canAssess, getOrCreateAssessment } from "@/server/services/assessment/store";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/assessments/:learnerId — get-or-create the SIGNED-IN ROLE's assessment
 * for this learner. The parent (onboarding) and an invited teacher / caregiver /
 * therapist all hit this same endpoint and receive the same instrument; the row
 * is keyed by the caller's id + role. `progress:read` is the coarse gate;
 * `canAssess` enforces role + relationship to the learner.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await canAssess(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "You can’t provide an assessment for this learner.", 403);
    }
    return ok(await getOrCreateAssessment(db, auth.actor, learnerId));
  });
}
