import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { canAssess, getOrCreateAssessment } from "@/server/services/assessment/store";
import { composeTaskRead, fetchCanonicalTask } from "@/server/services/assessment/canonical-task";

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
    const dto = await getOrCreateAssessment(db, auth.actor, learnerId);
    // OD-2 §2 and §3: the caller's authorized task and how far their
    // submission has travelled. This app knows the draft and the delivery; the
    // canonical service knows whether the contribution is required and whether
    // its evidence counts. When that read fails, access is reported as unknown
    // (null) and the sync state is never raised.
    const canonical = await fetchCanonicalTask(auth.actor, learnerId, dto.respondentRole);
    return ok(composeTaskRead(dto, canonical));
  });
}
