import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { initiateBrainCloneBuild } from "@/server/services/brain/cloneEvents";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * Parent-initiated Brain Clone build (AIVO-P1-12).
 *
 * The recovery path the watch UI lacked: when every prerequisite is satisfied
 * but the event-driven build never ran (crashed trigger, canonical-store
 * baseline the web spine never saw), this re-runs the SAME gated build —
 * buildCloneIfReady's preconditions (no existing clone, active COPPA consent)
 * all still hold, so clicking "build" can only re-run the trigger, never
 * bypass a gate. Blocked outcomes return plain-language blockers the UI shows
 * truthfully instead of "starting shortly" over nothing.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    return ok(await initiateBrainCloneBuild(db, auth.actor, learnerId));
  });
}
