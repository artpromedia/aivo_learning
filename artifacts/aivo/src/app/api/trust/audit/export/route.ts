import { authorize, guard } from "@/server/core/http";
import { fileResponse } from "@/server/core/export";
import { getDb } from "@/server/db/client";
import { exportAuditLog } from "@/server/services/trust/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return guard(async () => {
    const auth = await authorize("audit:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    // Stream the real CSV bytes as an attachment — not a JSON { url } placeholder.
    return fileResponse(await exportAuditLog(db, auth.actor));
  });
}
