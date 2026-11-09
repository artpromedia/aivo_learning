import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getAccessPlan } from "@/server/services/iep/accessPlan";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/access-plan — the tutor access plan built from the active IEP version. */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    return ok(await getAccessPlan(db, actor.tenantId, learnerId));
  });
}
