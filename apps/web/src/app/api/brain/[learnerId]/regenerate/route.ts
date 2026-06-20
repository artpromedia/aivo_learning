import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { regenerateBrainClone } from "@/server/services/brain/clone";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    return ok(await regenerateBrainClone(db, auth.actor, learnerId));
  });
}
