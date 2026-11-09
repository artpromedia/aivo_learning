import { z } from "zod";
import { NextResponse } from "next/server";
import { FOCUS_PROTOCOL_VERSION } from "@aivo/focus-contract";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { settleFocusSession } from "@/server/services/focus/sessions";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const StartEcho = z.object({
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

const Body = z.object({
  protocolVersion: z.literal(FOCUS_PROTOCOL_VERSION),
  deviceId: z.string().min(1),
  clientOperationId: z.string().min(8).max(64),
  serverSessionId: z.string().nullable().default(null),
  outcome: z.enum(["completed", "released", "expired", "overridden"]),
  reason: z.string().min(1),
  /** The device's honest verdict; the server never normalizes false to true. */
  releaseVerified: z.boolean(),
  /**
   * Tri-state evidence behind releaseVerified. Optional so envelopes queued
   * by an older build still settle; absent is derived from releaseVerified.
   */
  releaseEvidence: z.enum(["released", "held", "unknown"]).optional(),
  /** Native release attempts behind this verdict (telemetry + recovery UI). */
  releaseAttempts: z.number().int().min(0).max(99).optional(),
  occurredAt: z.string().min(1),
  /** Echo of the start envelope — settles the operation even when the start
   *  response (or the start itself) was lost. */
  start: StartEcho.nullable().default(null),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/sessions/terminal — protocol v2 terminal event.
 * Settles by clientOperationId, out-of-order safe: works when the start
 * never landed (reconstructed from the echo), and replays return the FIRST
 * settled outcome. Device-authenticated; audited.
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

    const { deviceId: _deviceId, ...terminalReq } = parsed.data;
    const result = await settleFocusSession(db, device, terminalReq as never);
    if ("error" in result) {
      if (result.error === "NOT_FOUND") {
        return fail("NOT_FOUND", "Unknown focus session operation (no start echo to reconstruct from)", 404);
      }
      return fail("INVALID", "Invalid focus session terminal", 400);
    }
    return ok(result.response);
  });
}
