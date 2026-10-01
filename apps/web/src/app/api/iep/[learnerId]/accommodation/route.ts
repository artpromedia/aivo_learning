import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { addAccommodation, type AddAccommodationInput } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/accommodation — add a real accommodation/modification (persisted). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as Partial<AddAccommodationInput>;
    if (!body.name?.trim()) return fail("BAD_REQUEST", "name required", 400);
    return ok(await addAccommodation(db, actor, learnerId, body as AddAccommodationInput));
  });
}
