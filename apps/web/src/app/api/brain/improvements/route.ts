import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getPipeline } from "@/server/services/brain/admin";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/brain/improvements — pipeline stages + the live improvement queue. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getPipeline(db, auth.actor));
  });
}
