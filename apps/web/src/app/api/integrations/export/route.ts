import { authorize, guard } from "@/server/core/http";
import { fileResponse } from "@/server/core/export";
import { getDb } from "@/server/db/client";
import { exportData } from "@/server/services/integrations/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("integrations:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const body = (await req.json().catch(() => ({}))) as { kind?: string };
    // Stream the real CSV/JSON export bytes as an attachment.
    return fileResponse(await exportData(db, auth.actor, body.kind ?? "cohort"));
  });
}
