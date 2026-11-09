import { z } from "zod";
import { headers } from "next/headers";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { redeemEnrollment } from "@/server/services/devices/enrollment";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  code: z.string().min(6).max(40),
  serial: z.string().min(3).max(64),
  model: z.string().max(80).optional(),
});

/** Tight budget: enrollment is a rare, human-paced event; 10/min/IP stops
 *  brute-forcing the (already high-entropy, short-TTL, single-use) codes. */
const ENROLL_LIMIT = 10;

/**
 * POST /api/devices/enroll — a factory-fresh device redeems its one-time
 * enrollment code (from the provisioning QR's admin extras, or typed by
 * hand). Unauthenticated by design — the code IS the credential — but
 * rate-limited per IP, single-use, expiring, and hash-compared. The response
 * carries the device's enrollment token exactly once.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const h = await headers();
    const ip = (h.get("x-forwarded-for")?.split(",")[0] ?? h.get("x-real-ip") ?? "unknown").trim();
    const rl = await checkRateLimitPolicy([
      { scope: "ip", id: ip, bucket: "device:enroll", limit: ENROLL_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many enrollment attempts — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const result = await redeemEnrollment(db, parsed.data);
    if ("error" in result) {
      // One generic 403 for all failure shapes — a prober can't distinguish
      // wrong / expired / used codes.
      return fail("ENROLLMENT_DENIED", "Enrollment code not accepted", 403);
    }
    return ok(result);
  });
}
