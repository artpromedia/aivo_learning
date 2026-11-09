import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { listIepPeople } from "@/server/services/iep/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/people — staff/provider directory for the wizard's responsible-staff & signers step. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await listIepPeople(db, auth.actor));
  });
}
