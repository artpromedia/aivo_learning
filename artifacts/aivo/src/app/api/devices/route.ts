import { authorize, ok, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getFleet } from "@/server/services/devices/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/devices — managed-tablet fleet KPIs, devices, OTA rings, MDM bridges. */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await getFleet(db, auth.actor));
  });
}
