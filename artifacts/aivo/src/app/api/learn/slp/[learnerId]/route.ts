import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getSlpDetail } from "@/server/services/special-needs/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/learn/slp/:learnerId — current articulation target with developmental norm, cueing level,
 *  and error classification (ASHA-aligned SLP detail). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const result = await getSlpDetail(db, auth.actor, learnerId);
    if (!result) return fail("FORBIDDEN", "No access to this learner", 403);
    return ok(result);
  });
}
