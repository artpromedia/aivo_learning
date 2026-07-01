import { authorizeDistrictOversight, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getDistrictIepSummary } from "@/server/services/iep/compliance";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/iep/district/summary — F-14: district IEP compliance KPIs computed from the LOCAL
 * iep_* tables (authored + ingested IEPs), tenant-scoped to the caller. Replaces the old
 * identity-svc read so authored/ingested IEPs are counted.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorizeDistrictOversight("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getDistrictIepSummary(db, auth.actor));
  });
}
