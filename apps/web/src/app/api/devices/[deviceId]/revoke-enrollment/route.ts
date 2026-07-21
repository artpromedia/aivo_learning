import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { revokeDeviceEnrollment } from "@/server/services/devices/enrollment";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/devices/:deviceId/revoke-enrollment — clear the device's
 * enrollment token so device auth fails closed everywhere (audited).
 * Wipe does this implicitly; this is the explicit lost-device action.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ deviceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("device:manage");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { deviceId } = await params;
    const revoked = await revokeDeviceEnrollment(db, auth.actor, deviceId);
    if (!revoked) return fail("NOT_FOUND", "Device not found", 404);
    return ok({ revoked: true });
  });
}
