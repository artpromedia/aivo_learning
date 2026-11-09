import { z } from "zod";
import { NextResponse } from "next/server";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { verifyRecoveryChallenge } from "@/server/services/focus/release";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  deviceId: z.string().min(1),
  /** The scanned QR token. Never logged; only its sha256 is compared. */
  token: z.string().min(16).max(2048),
  clientOperationId: z.string().min(8).max(64),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/recovery/verify — device-side verification of a
 * signed offline-recovery QR. Single-use, 10-min TTL, bound to the session's
 * clientOperationId; 3 failed attempts trigger a 5-minute cooldown plus a
 * security audit event (enforced in the service). Generic denial only.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const result = await verifyRecoveryChallenge(db, device, {
      token: parsed.data.token,
      clientOperationId: parsed.data.clientOperationId,
    });
    if ("error" in result) {
      if (result.error === "RATE_LIMITED") {
        const res = fail("RATE_LIMITED", "Too many recovery attempts — wait before retrying", 429);
        if (result.retryAfterSeconds) res.headers.set("retry-after", String(result.retryAfterSeconds));
        return res;
      }
      return fail("RECOVERY_DENIED", "Recovery code not accepted", 403);
    }
    return ok({ verified: true });
  });
}
