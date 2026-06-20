import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { runSync, type SyncPayload } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Run a roster sync (optionally mapping a OneRoster CSV / Clever / OneRoster user payload). */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { id } = await params;
    const body = (await req.json().catch(() => ({}))) as SyncPayload;
    return ok(await runSync(db, auth.actor, id, body));
  });
}
