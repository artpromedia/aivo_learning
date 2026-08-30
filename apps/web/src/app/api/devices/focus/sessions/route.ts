import { z } from "zod";
import { NextResponse } from "next/server";
import { FOCUS_PROTOCOL_VERSION } from "@aivo/focus-contract";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { startFocusSession, type FocusStartError } from "@/server/services/focus/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  protocolVersion: z.literal(FOCUS_PROTOCOL_VERSION),
  deviceId: z.string().min(1),
  clientOperationId: z.string().min(8).max(64),
  learnerId: z.string().min(1),
  sessionType: z.string().min(1),
  sessionRef: z.string().min(1),
  requestedCapability: z.string().min(1),
  verifiedCapability: z.string().min(1),
  policyVersion: z.number().int().min(0),
  policyChecksum: z.string().max(128),
  startedAt: z.string().min(1),
  localDeadline: z.string().min(1),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

const START_ERRORS: Record<FocusStartError, { code: string; message: string; status: number }> = {
  ENTITLEMENT_DENIED: { code: "ENTITLEMENT_DENIED", message: "Focus is not enabled for this learner", status: 403 },
  POLICY_DISABLED: { code: "POLICY_DISABLED", message: "Focus policy does not protect this session", status: 409 },
  LEARNER_NOT_LINKED: { code: "LEARNER_NOT_LINKED", message: "Device is not linked to this learner", status: 403 },
  SESSION_REF_MISMATCH: { code: "SESSION_REF_MISMATCH", message: "Session reference does not belong to this learner", status: 409 },
  // A kill switch blocks NEW starts only. It is a permanent refusal for this
  // attempt (503 would make the device queue and retry a start an operator
  // deliberately stopped), and it never touches sessions already running or
  // settled-but-unverified rows waiting in the recovery queue.
  KILL_SWITCH: { code: "FOCUS_UNAVAILABLE", message: "Focus sessions are not available right now", status: 409 },
  INVALID: { code: "INVALID", message: "Invalid focus session start", status: 400 },
};

/**
 * POST /api/devices/focus/sessions — protocol v2 session start. Idempotent
 * by clientOperationId: a replay returns the same serverSessionId (and the
 * settled outcome once terminal). Device-authenticated; audited.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const rl = await checkRateLimitPolicy([
      { scope: "user", id: `device:${device.id}`, bucket: "device:focus-session", limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }

    const { deviceId: _deviceId, ...startReq } = parsed.data;
    const result = await startFocusSession(db, device, startReq as never);
    if ("error" in result) {
      const e = START_ERRORS[result.error];
      return fail(e.code, e.message, e.status);
    }
    return ok(result.response);
  });
}
