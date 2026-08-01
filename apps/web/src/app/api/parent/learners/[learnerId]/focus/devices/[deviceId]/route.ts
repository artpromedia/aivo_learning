import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { removeDeviceLink } from "@/server/services/focus/pairing";
import { scopeGuardianLearner } from "../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * DELETE /api/parent/learners/:learnerId/focus/devices/:deviceId — remove
 * the learner-device link. Active sessions are ended SAFELY first (doc 06);
 * the device row survives for re-pairing. Guardian-scoped; audited + event.
 */
export async function DELETE(_req: Request, { params }: { params: Promise<{ learnerId: string; deviceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, deviceId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    const removed = await removeDeviceLink(db, auth.actor, { learnerId, deviceId });
    if (!removed) return fail("NOT_FOUND", "Device link not found", 404);
    return ok({ removed: true });
  });
}
