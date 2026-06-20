import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { verifyAudit } from "@/server/services/trust/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/trust/audit/verify — WORM tamper check on the per-tenant audit chain. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await verifyAudit(db, auth.actor));
  });
}
