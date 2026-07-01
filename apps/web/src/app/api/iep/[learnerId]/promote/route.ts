import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { promoteToActive } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** POST /api/iep/:learnerId/promote — promote the learner's DRAFT IEP to ACTIVE (archives prior active). */
export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const body = (await req.json().catch(() => ({}))) as { profileId?: string };
    return ok(await promoteToActive(db, auth.actor, learnerId, body.profileId));
  });
}
