import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { buildLearnerProfile, loraReadiness, getAdapterStatus, syncAdapterStatus } from "@/server/services/brain/personalization";
import { assertCanReadLearner } from "@/server/core/scope";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/brain/personalization/:learnerId — the learner's cached profile card (the "Claude +
 * per-student context" prefix), LoRA readiness, and the per-student adapter status (Phase B). Any
 * in-flight training job is reconciled best-effort against the trainer on read.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "No access to this learner", 403);
    const profile = await buildLearnerProfile(db, auth.actor.tenantId, learnerId);
    if (!profile) return fail("NOT_FOUND", "No Brain Clone for this learner", 404);
    const readiness = await loraReadiness(db, auth.actor.tenantId, learnerId);
    const adapter = (await syncAdapterStatus(db, auth.actor.tenantId, learnerId).catch(() => null)) ?? (await getAdapterStatus(db, auth.actor.tenantId, learnerId));
    return ok({
      version: profile.version,
      cacheKey: profile.profileHash,
      facts: profile.facts,
      profileText: profile.profileText,
      readiness,
      adapter: adapter ? { status: adapter.status, adapterId: adapter.adapterId, baseModel: adapter.baseModel, datasetSize: adapter.datasetSize } : null,
    });
  });
}
