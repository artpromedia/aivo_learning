import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { issueRecoveryChallenge } from "@/server/services/focus/release";
import { scopeGuardianLearner } from "../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/parent/learners/:learnerId/focus/devices/:deviceId/recovery —
 * mint the signed offline-recovery QR payload (single-use, 10-min TTL,
 * bound to the active session's clientOperationId). The token is returned
 * exactly once and never logged. Guardian-scoped; audited.
 */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string; deviceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, deviceId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    const result = await issueRecoveryChallenge(db, auth.actor, { deviceId });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return fail("NOT_FOUND", "Device not found", 404);
      return fail("NO_ACTIVE_SESSION", "No active Focus session on this device", 409);
    }
    return ok(result);
  });
}
