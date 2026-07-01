import { authorizeDistrictOversight, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getDistrictIepLearners } from "@/server/services/iep/compliance";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/iep/district/learners — F-14: every learner with a LOCAL IEP profile (authored or
 * ingested), soonest review first, tenant-scoped to the caller.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorizeDistrictOversight("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getDistrictIepLearners(db, auth.actor));
  });
}
