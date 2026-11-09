import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getGoalTimeline } from "@/server/services/iep/progressSync";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/goal/:goalId/timeline — unified manual + probe + AI progress timeline. */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string; goalId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, goalId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const result = await getGoalTimeline(db, actor, learnerId, goalId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
