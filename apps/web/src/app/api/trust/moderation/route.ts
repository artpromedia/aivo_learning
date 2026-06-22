import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getModerationQueue } from "@/server/services/trust/moderation";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/trust/moderation — the content-moderation queue (pending + appeals). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getModerationQueue(db, auth.actor));
  });
}
