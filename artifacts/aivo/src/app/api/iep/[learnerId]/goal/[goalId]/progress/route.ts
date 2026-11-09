import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { logGoalProgress } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/goal/:goalId/progress — log a manual progress observation (persisted). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string; goalId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, goalId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { value?: number; note?: string };
    if (typeof body.value !== "number" || Number.isNaN(body.value)) return fail("BAD_REQUEST", "numeric value required", 400);
    return ok(await logGoalProgress(db, actor, learnerId, goalId, body.value, body.note));
  });
}
