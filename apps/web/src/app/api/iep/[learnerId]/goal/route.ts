import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { addGoal, type AddGoalInput } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/goal — add a real annual goal (also used by "add from goal bank"). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as Partial<AddGoalInput>;
    if (!body.text?.trim()) return fail("BAD_REQUEST", "text required", 400);
    return ok(await addGoal(db, actor, learnerId, body as AddGoalInput));
  });
}
