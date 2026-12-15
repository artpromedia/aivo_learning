import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { toggleAccommodation } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PATCH /api/iep/:learnerId/accommodation/:accommodationId — toggle enabled (persisted). */
export async function PATCH(req: Request, { params }: { params: Promise<{ learnerId: string; accommodationId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, accommodationId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as { enabled?: boolean; reason?: string };
    if (typeof body.enabled !== "boolean") return fail("BAD_REQUEST", "enabled boolean required", 400);
    if (!body.enabled && !(typeof body.reason === "string" && body.reason.trim())) {
      return fail(
        "REASON_REQUIRED",
        "A reason is required to switch off an accommodation in the plan in force.",
        400,
      );
    }
    return ok(await toggleAccommodation(db, actor, learnerId, accommodationId, body.enabled, body.reason));
  });
}
