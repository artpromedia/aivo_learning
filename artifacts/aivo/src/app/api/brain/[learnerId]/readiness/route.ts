import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getBrainCloneReadiness } from "@/server/services/brain/readiness";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/brain/:learnerId/readiness — authoritative Brain Clone readiness (scoped + audited). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    return ok(await getBrainCloneReadiness(db, auth.actor, learnerId));
  });
}
