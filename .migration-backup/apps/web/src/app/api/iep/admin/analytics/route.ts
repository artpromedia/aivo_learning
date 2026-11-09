import { authorizeDistrictOversight, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getIepLifecycleAnalytics } from "@/server/services/iep/analytics";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/iep/admin/analytics — lifecycle/oversight metrics for admin roles
 * (platform/district/school/sped_lead). Aggregates only; per-learner data
 * stays behind the relationship-scoped routes.
 */
export async function GET() {
  return guard(async () => {
    const auth = await authorizeDistrictOversight("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getIepLifecycleAnalytics(db, auth.actor));
  });
}
