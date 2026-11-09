import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { scratchPadHistory } from "@/server/services/scratch-pad/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/learn/scratch-pad/learners/:learnerId/history — recent scratch pad work. */
export async function GET(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const limit = Number.parseInt(new URL(req.url).searchParams.get("limit") ?? "20", 10) || 20;
    const result = await scratchPadHistory(db, auth.actor, learnerId, limit);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
