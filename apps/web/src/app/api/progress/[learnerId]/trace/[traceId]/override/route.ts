import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { overrideDecision } from "@/server/services/progress/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string; traceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId, traceId } = await params;
    return ok(await overrideDecision(db, auth.actor, learnerId, traceId));
  });
}
