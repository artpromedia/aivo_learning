import { z } from "zod";
import { authorize, ok, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { pushOtaRing } from "@/server/services/devices/mdm";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ ring: z.number().int().min(0).max(2) });

/** POST /api/devices/ota — push the staged OTA update to every device in a ring (device:manage). */
export async function POST(req: Request) {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    return ok(await pushOtaRing(db, auth.actor, parsed.data.ring));
  });
}
