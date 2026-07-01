import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { editPlaafp } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** PATCH /api/iep/:learnerId/plaafp/:plaafpId — edit a present-levels narrative (persisted). */
export async function PATCH(req: Request, { params }: { params: Promise<{ learnerId: string; plaafpId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, plaafpId } = await params;
    const body = (await req.json().catch(() => ({}))) as { text?: string };
    if (!body.text?.trim()) return fail("BAD_REQUEST", "text required", 400);
    return ok(await editPlaafp(db, auth.actor, learnerId, plaafpId, body.text));
  });
}
