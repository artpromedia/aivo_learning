import { authorizeDistrictOversight, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getTransitionCompliance } from "@/server/services/transition/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/transition/compliance — the district/tenant Indicator 13/14 rollup for
 * SPP/APR reporting. The rollup enumerates EVERY transition plan in the tenant, so
 * (like /api/iep/district/*) it takes the org-oversight gate on top of the shared
 * `iep:read` permission the per-learner transition routes use. Audited by the service.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorizeDistrictOversight("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getTransitionCompliance(db, auth.actor));
  });
}
