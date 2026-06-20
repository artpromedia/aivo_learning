import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { recordProbe } from "@/server/services/progress/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Record a CBM probe → publishes PROBE_RECORDED (drives the 4-point rule + Living-IEP engine). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const body = (await req.json().catch(() => ({}))) as { seriesId?: string; score?: number; task?: string };
    if (!body.seriesId || typeof body.score !== "number") return fail("BAD_REQUEST", "seriesId and numeric score are required", 400);
    return ok(await recordProbe(db, auth.actor, learnerId, { seriesId: body.seriesId, score: body.score, task: body.task }));
  });
}
