import { scopeActorToLearner } from "@/server/core/scope";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { scheduleMeeting, type ScheduleMeetingInput } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/meeting — schedule a real IEP meeting (persisted). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    const body = (await req.json().catch(() => ({}))) as Partial<ScheduleMeetingInput>;
    if (!body.title?.trim()) return fail("BAD_REQUEST", "title required", 400);
    if (!body.scheduledFor) return fail("BAD_REQUEST", "scheduledFor required", 400);
    return ok(await scheduleMeeting(db, actor, learnerId, body as ScheduleMeetingInput));
  });
}
