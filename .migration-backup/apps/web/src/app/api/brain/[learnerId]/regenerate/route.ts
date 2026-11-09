import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { regenerateBrainClone } from "@/server/services/brain/clone";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const body = (await req.json().catch(() => null)) as { note?: string } | null;
    const note = typeof body?.note === "string" ? body.note : undefined;
    return ok(await regenerateBrainClone(db, auth.actor, learnerId, note));
  });
}
