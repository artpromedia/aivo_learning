import { z } from "zod";
import { getActor, ok, fail, guard } from "@/server/core/http";
import { can } from "@/server/core/rbac";
import { parseJson } from "@/server/core/validate";
import { getDb } from "@/server/db/client";
import { and, eq } from "drizzle-orm";
import * as s from "@/server/db/schema";
import { authenticateDevice } from "@/server/services/devices/policy";
import { overrideLockSession } from "@/server/services/devices/lock-sessions";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

const Body = z.object({
  deviceId: z.string().min(1),
  /** Required on the device path; ignored for a device:manage actor. */
  passcode: z.string().min(1).optional(),
});

const bearer = (req: Request) => req.headers.get("authorization")?.match(/^Bearer\s+(.+)$/i)?.[1] ?? null;

/**
 * POST /api/devices/lock-sessions/:id/override — early unlock.
 * Two paths, both audited with the acting identity:
 *  - a signed-in actor holding device:manage (admin console) — no passcode;
 *  - the enrolled device presenting the policy's kiosk exitPasscode (the
 *    teacher/parent typed it on the Pad), honored only when the policy's
 *    lessonLock.allowTeacherOverride is on.
 */
export async function POST(req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const parsed = await parseJson(req, Body);
    if (parsed instanceof NextResponse) return parsed;
    const db = await getDb();
    const { id } = await params;

    const actor = await getActor();
    if (actor && can(actor, "device:manage")) {
      const [device] = await db
        .select()
        .from(s.devices)
        .where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.id, parsed.data.deviceId)));
      if (!device) return fail("NOT_FOUND", "Device not found", 404);
      const result = await overrideLockSession(db, device, id, { actor });
      if ("error" in result) return overrideError(result.error);
      return ok(result.session);
    }

    const device = await authenticateDevice(db, parsed.data.deviceId, bearer(req));
    if (!device) return fail("DEVICE_UNAUTHENTICATED", "Unknown device or bad enrollment token", 401);
    if (!parsed.data.passcode) return fail("PASSCODE_REQUIRED", "Override passcode required", 400);
    const result = await overrideLockSession(db, device, id, { passcode: parsed.data.passcode });
    if ("error" in result) return overrideError(result.error);
    return ok(result.session);
  });
}

function overrideError(error: "NOT_FOUND" | "NOT_LOCKED" | "FORBIDDEN") {
  if (error === "NOT_FOUND") return fail("NOT_FOUND", "Lock session not found", 404);
  if (error === "FORBIDDEN") return fail("FORBIDDEN", "Override not permitted", 403);
  return fail("NOT_LOCKED", "Lock session is not in a locked state", 409);
}
