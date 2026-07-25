import { z } from "zod";
import { ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { checkRateLimitPolicy, DEFAULT_LIMIT, DEFAULT_WINDOW_MS } from "@/server/core/ratelimit";
import { getDb } from "@/server/db/client";
import { authenticateDevice, diffPoliciesForDevice } from "@/server/services/devices/policy";
import { activeLockSession } from "@/server/services/devices/lock-sessions";
import { scanDrift, recordDriftScan } from "@/server/services/devices/mdm";
import { effectivePolicyFor } from "@/server/services/devices/policy";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  deviceId: z.string().min(1),
  /** Policy versions the device currently holds, keyed by scope. */
  policyVersions: z.record(z.string(), z.number().int().min(0)).default({}),
  /** Optional applied-state report → server-side drift scan. */
  appliedState: z
    .object({
      kiosk: z
        .object({
          enabled: z.boolean().optional(),
          mode: z.string().optional(),
          allowedApps: z.array(z.string()).optional(),
          lockHome: z.boolean().optional(),
          blockStatusBar: z.boolean().optional(),
        })
        .optional(),
      restrictions: z
        .object({ camera: z.boolean().optional(), bluetooth: z.boolean().optional(), installUnknownApps: z.boolean().optional() })
        .optional(),
    })
    .optional(),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/sync — device pull-sync (modeled on the legacy
 * POST /policy/sync). Authenticated as the ENROLLED DEVICE via its enrollment
 * token. Returns the policy diff for the versions the device reported, the
 * device's active lock-session state (so a rebooted Pad re-engages an
 * in-flight Lesson Lock), and any drift findings from the applied-state scan.
 */
export async function POST(req: Request) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    const rl = await checkRateLimitPolicy([
      { scope: "user", id: `device:${device.id}`, bucket: "device:sync", limit: DEFAULT_LIMIT, windowMs: DEFAULT_WINDOW_MS },
    ]);
    if (!rl.ok) {
      const res = fail("RATE_LIMITED", "Too many requests — slow down", 429);
      res.headers.set("retry-after", String(rl.retryAfterSeconds));
      return res;
    }

    const policies = await diffPoliciesForDevice(db, device, parsed.data.policyVersions ?? {});
    const lockSession = await activeLockSession(db, device);
    let drift: ReturnType<typeof scanDrift> = [];
    if (parsed.data.appliedState) {
      const { config } = await effectivePolicyFor(db, device);
      drift = scanDrift(config, parsed.data.appliedState);
      await recordDriftScan(db, device, drift);
    }
    return ok({ policies, lockSession, drift });
  });
}
