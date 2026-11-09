import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getMasterBrain } from "@/server/services/brain/admin";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/brain/master — master-model stats + the 14-domain knowledge map. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getMasterBrain(db, auth.actor));
  });
}
