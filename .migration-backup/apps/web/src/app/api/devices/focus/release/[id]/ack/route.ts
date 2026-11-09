import { z } from "zod";
import { NextResponse } from "next/server";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { acknowledgeRelease } from "@/server/services/focus/release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({ deviceId: z.string().min(1) });

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/release/:id/ack — the device acknowledges a
 * delivered remote-release command (delivered → device_acknowledged). This
 * is NOT success: "Released ✓" waits for platform verification (/verify).
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const { id } = await params;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const rl = await checkRateLimitPolicy([
      { scope: "user", id: `device:${device.id}`, bucket: "device:focus-release", limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }
    const result = await acknowledgeRelease(db, device, id);
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return fail("NOT_FOUND", "Release command not found", 404);
      return fail("BAD_STATE", "Release command is not awaiting acknowledgement", 409);
    }
    return ok(result.release);
  });
}
