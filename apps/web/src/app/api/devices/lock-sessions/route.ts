import { z } from "zod";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { startLockSession, listLockSessions } from "@/server/services/devices/lock-sessions";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/devices/lock-sessions — recent lock-session activity (admin). */
export async function GET() {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    return ok(await listLockSessions(db, auth.actor));
  });
}

const Body = z.object({
  deviceId: z.string().min(1),
  learnerId: z.string().min(1),
  lessonRef: z.string().min(1),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/lock-sessions — device reports a lesson session start →
 * creates a 'locked' session (idempotent per device+lessonRef). Device-
 * authenticated; audited.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const rl = await checkRateLimitPolicy([
      { scope: "user", id: `device:${device.id}`, bucket: "device:lock-session", limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }
    const { session, created } = await startLockSession(db, device, parsed.data);
    return ok({ session, created });
  });
}
