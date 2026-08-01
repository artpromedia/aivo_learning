import { NextResponse } from "next/server";
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { requestRemoteRelease, listReleaseCommands } from "@/server/services/focus/release";
import { scopeGuardianLearner } from "../../../shared";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/learners/:learnerId/focus/devices/:deviceId/release — the
 * device's release commands, newest first (lazy timeout applied). The Focus
 * Center polls THIS to render the release rail truthfully: pending states
 * stay "requested/delivered/acknowledged"; "Released ✓" appears only at
 * platform_release_verified/completed. Guardian-scoped.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string; deviceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, deviceId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    return ok(await listReleaseCommands(db, auth.actor.tenantId, deviceId));
  });
}

/**
 * POST /api/parent/learners/:learnerId/focus/devices/:deviceId/release —
 * guardian-authenticated remote release request. The caller's role must be
 * allowed by the effective policy's releaseRoles (server-checked); the
 * command then travels requested → delivered → device_acknowledged →
 * platform_release_verified → completed. Nothing here claims "Released".
 */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string; deviceId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read"); // parents AND caregivers; role gate below
    if (auth instanceof NextResponse) return auth;
    const { learnerId, deviceId } = await params;
    const db = await getDb();
    if (!(await scopeGuardianLearner(db, auth.actor, learnerId))) return fail("NOT_FOUND", "Learner not found", 404);
    const result = await requestRemoteRelease(db, auth.actor, { deviceId });
    if ("error" in result) {
      if (result.error === "NOT_FOUND") return fail("NOT_FOUND", "Device not found", 404);
      if (result.error === "NO_ACTIVE_SESSION") return fail("NO_ACTIVE_SESSION", "No active Focus session on this device", 409);
      return fail("FORBIDDEN", "Your role is not permitted to release this session", 403);
    }
    return ok(result.release);
  });
}
