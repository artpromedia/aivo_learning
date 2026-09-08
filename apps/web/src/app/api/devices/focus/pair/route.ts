import { headers } from "next/headers";
import { parseFocusPairRequest } from "@aivo/focus-contract";
import { ok, fail, guard } from "@/server/core/http";
import { checkRateLimitPolicy, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice } from "@/server/services/devices/policy";
import { redeemPairingCode } from "@/server/services/focus/pairing";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Same tight budget as device enrollment: pairing is human-paced. */
const PAIR_LIMIT = 10;

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/focus/pair — a family device redeems a parent-minted
 * pairing code. The wire shape is the ONE versioned contract in
 * @aivo/focus-contract/pairing (FocusPairRequest → FocusPairResponse),
 * runtime-validated on both ends — the same parser the mobile client
 * mirrors, so the two sides cannot drift apart again (audit F02).
 *
 * Unauthenticated by design for a FRESH device (the code IS the credential)
 * but IP rate-limited 10/min, single-use, short-TTL, hash-compared; every
 * denial collapses to ONE generic 403. An ALREADY-ENROLLED device re-attaches
 * by sending its deviceId + bearer credentials, which are verified before the
 * code is consulted. Nothing LINKS here — the parent must still confirm. The
 * response carries a new device's token exactly once (or a retry rotation);
 * managementMode/platform authority is SERVER-derived, never client-supplied
 * (audit F07).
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
    let raw: unknown;
    try {
      raw = await req.json();
    } catch {
      return fail("BAD_JSON", "Request body must be valid JSON", 400);
    }
    const parsed = parseFocusPairRequest(raw);
    if (!parsed.ok) return fail("VALIDATION", parsed.error, 400);
    const db = await getDb();

    // Re-attach path: the device authenticates itself before redeeming.
    let existingDevice = null;
    if (parsed.value.deviceId) {
      existingDevice = await authenticateDevice(db, parsed.value.deviceId, bearer(req));
      if (!existingDevice) return fail("PAIRING_DENIED", "Pairing code not accepted", 403);
    }

    const result = await redeemPairingCode(db, {
      code: parsed.value.code,
      report: {
        installationId: parsed.value.installationId,
        model: parsed.value.model,
        platform: parsed.value.platform,
        capabilityReport: parsed.value.capabilityReport ?? null,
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
