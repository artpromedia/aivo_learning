import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { postLtiScore } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** LTI 1.3 AGS grade passback to the platform's gradebook. */
export async function POST(req: Request, { params }: { params: Promise<{ lineItemId: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { lineItemId } = await params;
    const body = (await req.json().catch(() => ({}))) as { userId?: string; scoreGiven?: number; comment?: string };
    if (!body.userId || typeof body.scoreGiven !== "number") return fail("BAD_REQUEST", "userId and numeric scoreGiven are required", 400);
    return ok(await postLtiScore(db, auth.actor, lineItemId, { userId: body.userId, scoreGiven: body.scoreGiven, comment: body.comment }));
  });
}
