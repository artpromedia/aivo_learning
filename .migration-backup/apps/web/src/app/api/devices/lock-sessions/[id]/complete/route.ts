import { z } from "zod";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { completeLockSession } from "@/server/services/devices/lock-sessions";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ deviceId: z.string().min(1) });
const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/lock-sessions/:id/complete — the lesson finished; the
 * locked session transitions to 'completed' and the Pad unlocks. Device-
 * authenticated; audited.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const { id } = await params;
    const result = await completeLockSession(db, device, id);
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return fail("NOT_FOUND", "Lock session not found", 404);
      return fail("NOT_LOCKED", "Lock session is not in a locked state", 409);
    }
    return ok(result.session);
  });
}
