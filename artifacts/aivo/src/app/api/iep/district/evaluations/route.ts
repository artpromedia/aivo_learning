import { authorizeDistrictOversight, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getDistrictIepEvaluations } from "@/server/services/iep/compliance";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/iep/district/evaluations — F-14: imported-IEP pipeline still in human review (the local
 * analogue of "evaluations in progress"), tenant-scoped to the caller.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorizeDistrictOversight("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getDistrictIepEvaluations(db, auth.actor));
  });
}
