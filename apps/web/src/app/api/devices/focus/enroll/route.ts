import { z } from "zod";
import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import {
  createManagedAndroidFocusEnrollment,
  redeemManagedAndroidFocusEnrollment,
} from "@/server/services/focus/enrollment";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const MintBody = z.object({
  action: z.literal("mint"),
  name: z.string().max(120).optional(),
  pool: z.string().max(64).optional(),
  ttlMinutes: z.number().int().min(5).max(1440).optional(),
});

const RedeemBody = z.object({
  action: z.literal("redeem"),
  code: z.string().min(4).max(64),
  serial: z.string().min(2).max(128),
  model: z.string().max(120).optional(),
  osVersion: z.string().max(64).optional(),
  appVersion: z.string().max(32).optional(),
  isDeviceOwner: z.boolean(),
});

const Body = z.discriminatedUnion("action", [MintBody, RedeemBody]);

/**
 * POST /api/devices/focus/enroll — Managed Android Device Owner Focus
 * provisioning (`mint` for admins, `redeem` for DPC-provisioned tablets).
 * Gated on `focusManagedAndroid` (`AIVO_FEATURE_FOCUS_MANAGED_ANDROID` /
 * `AIVO_KILL_FOCUS_MANAGED_ANDROID`).
 */
export async function POST(req: Request) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();

    if (parsed.data.action === "mint") {
      const auth = await authorize("device:manage");
      if (auth instanceof NextResponse) return auth;
      const apiBase = new URL(req.url).origin;
      const res = await createManagedAndroidFocusEnrollment(db, auth.actor, {
        name: parsed.data.name,
        pool: parsed.data.pool,
        ttlMinutes: parsed.data.ttlMinutes,
        apiBase,
      });
      if ("error" in res) {
        return fail(
          "MANAGED_ANDROID_DISABLED",
          "Managed Android Focus provisioning is disabled for this tenant.",
          403,
        );
      }
      return ok(res);
    }

    const res = await redeemManagedAndroidFocusEnrollment(db, parsed.data);
    if ("error" in res) {
      if (res.error === "MANAGED_ANDROID_DISABLED") {
        return fail(
          "MANAGED_ANDROID_DISABLED",
          "Managed Android Focus provisioning is disabled for this tenant.",
          403,
        );
      }
      if (res.error === "DEVICE_OWNER_REQUIRED") {
        return fail(
          "DEVICE_OWNER_REQUIRED",
          "Managed Android enrollment requires verified Device Owner state.",
          409,
        );
      }
      return fail("ENROLLMENT_DENIED", "Enrollment code not accepted.", 403);
    }
    return ok(res);
  });
}
