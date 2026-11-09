/**
 * GET /api/family/adaptive/learners/:learnerId/overview — parent family
 * overview projection (design_handoff_aivo_day_one_intelligence
 * PARENT-OVERVIEW-01, web-local self-contained topology).
 *
 * Read-time derivation over the real local stores (lesson sessions,
 * retention checks, plan events). Answers the house Result transport with an
 * adaptive SourceEnvelope payload — a week with no evidence is
 * `not-enough-evidence`, never zeros presented as measurement.
 *
 * Scope: authorize(progress:read) + assertCanReadLearner — parents and
 * caregivers read ONLY learners whose guardianIds include them (F-15);
 * learners themselves are not admitted (adult surface).
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import { readFamilyOverview } from "@/server/services/adaptive-family/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    return ok(await readFamilyOverview(db, auth.actor.tenantId, learnerId, new Date()));
  });
}
