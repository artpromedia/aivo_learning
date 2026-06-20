import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getLivingIep } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    return ok(await getLivingIep(db, auth.actor, learnerId));
  });
}
