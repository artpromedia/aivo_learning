import { authorize, guard } from "@/server/core/http";
import { fileResponse } from "@/server/core/export";
import { getDb } from "@/server/db/client";
import { downloadVpat } from "@/server/services/trust/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST() {
  return guard(async () => {
    const auth = await authorize("trust:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    // Stream the real VPAT markdown bytes as an attachment (not a JSON { url }).
    return fileResponse(await downloadVpat(db, auth.actor));
  });
}
