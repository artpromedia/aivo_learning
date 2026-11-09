import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { submitScratchPad } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/learn/scratch-pad/sessions/:sessionId/submit — finalize (idempotent). */
export async function POST(_req: Request, { params }: { params: Promise<{ sessionId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { sessionId } = await params;
    const result = await submitScratchPad(db, auth.actor, sessionId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    if ("notFound" in result) return fail("NOT_FOUND", "Session not found", 404);
    return ok(result);
  });
}
