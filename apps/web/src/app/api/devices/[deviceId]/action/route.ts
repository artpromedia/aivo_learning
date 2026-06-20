import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { remoteAction } from "@/server/services/devices/service";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ action: z.enum(["lock", "locate", "wipe"]) });

/** POST /api/devices/:deviceId/action — remote lock / locate / wipe (high-sensitivity, audited). */
export async function POST(req: Request, { params }: { params: Promise<{ deviceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { deviceId } = await params;
    const result = await remoteAction(db, auth.actor, deviceId, parsed.data.action);
    if (!result) return fail("NOT_FOUND", "Device not found", 404);
    return ok(result);
  });
}
