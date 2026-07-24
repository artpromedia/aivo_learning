import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listRecommendations } from "@/server/services/iep/recommendations";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/recommendations?learnerId=&status= — the Main Brain recommendation inbox (relationship-scoped). */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const url = new URL(req.url);
    const rows = await listRecommendations(db, auth.actor, {
      learnerId: url.searchParams.get("learnerId") ?? undefined,
      status: url.searchParams.get("status") ?? undefined,
    });
    return ok(rows);
  });
}
