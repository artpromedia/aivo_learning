import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getBrainCloneState } from "@/server/services/brain/clone";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    return ok(await getBrainCloneState(db, auth.actor, learnerId, true));
  });
}
