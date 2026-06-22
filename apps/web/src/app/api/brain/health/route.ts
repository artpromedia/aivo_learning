import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { computeDrift } from "@/server/services/monitoring/drift";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/brain/health — per-subject model drift snapshots (calibration error + PSI + status). */
export async function GET(req: Request) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const subject = new URL(req.url).searchParams.get("subject") ?? undefined;
    return ok(await computeDrift(db, auth.actor, subject));
  });
}
