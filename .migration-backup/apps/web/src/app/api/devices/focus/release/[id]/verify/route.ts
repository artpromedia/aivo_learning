import { z } from "zod";
import { NextResponse } from "next/server";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { verifyRelease } from "@/server/services/focus/release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  deviceId: z.string().min(1),
  /** Platform truth: did the NATIVE release verify (lock task ended / shields
   *  dropped)? False marks the command failed for retry — never a claim. */
  releaseVerified: z.boolean(),
  /** Tri-state evidence behind the verdict (optional; older builds omit it). */
  releaseEvidence: z.enum(["released", "held", "unknown"]).optional(),
  detail: z.string().max(240).optional(),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/release/:id/verify — platform-verification
 * callback. Only THIS evidence moves the command to completed and settles
 * the session as adult-released; nothing auto-completes.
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
    const result = await verifyRelease(db, device, id, {
      releaseVerified: parsed.data.releaseVerified,
      releaseEvidence: parsed.data.releaseEvidence,
      detail: parsed.data.detail,
    });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return fail("NOT_FOUND", "Release command not found", 404);
      return fail("BAD_STATE", "Release command is not awaiting verification", 409);
    }
    return ok(result.release);
  });
}
