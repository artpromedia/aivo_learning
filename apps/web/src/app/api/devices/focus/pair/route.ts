import { z } from "zod";
import { headers } from "next/headers";
import { NextResponse } from "next/server";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { redeemPairingCode } from "@/server/services/focus/pairing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  code: z.string().min(6).max(24),
  serial: z.string().min(3).max(64),
  model: z.string().max(80).optional(),
  platform: z.enum(["aivoos", "android", "ios"]),
  managementMode: z.string().min(1).max(40),
  /** PII-safe capability report (counts only — never app identities). */
  capabilityReport: z
    .object({
      capability: z.string().max(48).optional(),
      capabilityStatus: z.string().max(48).optional(),
      appVersion: z.string().max(32).optional(),
      osVersion: z.string().max(64).optional(),
      iosSelection: z
        .object({ apps: z.number().int().min(0), categories: z.number().int().min(0), domains: z.number().int().min(0) })
        .optional(),
    })
    .optional(),
  /** Reassignment path: an ALREADY-ENROLLED device redeems with its own
   *  credentials (Authorization bearer) + this id. */
  deviceId: z.string().optional(),
});

/** Same tight budget as device enrollment: pairing is human-paced. */
const PAIR_LIMIT = 10;

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/pair — a family device redeems a parent-minted
 * pairing code. Unauthenticated by design (the code IS the credential) but
 * IP rate-limited 10/min, single-use, short-TTL, hash-compared; every
 * failure collapses to ONE generic denial. Nothing LINKS here — the parent
 * must still confirm. The response carries a new device's token exactly once.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const h = await headers();
    const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
    const rl = await checkRateLimitPolicy([
      { scope: "ip", id: ip, bucket: "focus:pair", limit: PAIR_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many pairing attempts — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();

    // Reassignment path: the device authenticates itself before redeeming.
    let existingDevice = null;
    if (parsed.data.deviceId) {
      existingDevice = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
      if (!existingDevice) return fail("PAIRING_DENIED", "Pairing code not accepted", 403);
    }

    const result = await redeemPairingCode(db, {
      code: parsed.data.code,
      report: {
        serial: parsed.data.serial,
        model: parsed.data.model,
        platform: parsed.data.platform,
        managementMode: parsed.data.managementMode,
        capabilityReport: parsed.data.capabilityReport ?? null,
      },
      existingDevice,
    });
    if ("error" in result) {
      // One generic 403 for all failure shapes — a prober can't distinguish
      // wrong / expired / used codes, tenant mismatches or duplicate hardware.
      return fail("PAIRING_DENIED", "Pairing code not accepted", 403);
    }
    return ok(result);
  });
}
