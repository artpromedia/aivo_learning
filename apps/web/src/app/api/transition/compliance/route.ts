import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getTransitionCompliance } from "@/server/services/transition/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/transition/compliance — district SPP/APR rollup: Indicator 13 (% compliant 16+ plans)
 *  + Indicator 14 (post-school engagement of surveyed leavers). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getTransitionCompliance(db, auth.actor));
  });
}
