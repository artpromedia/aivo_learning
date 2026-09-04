/**
 * GET /api/family/adaptive/learners/:learnerId/plan-changes — the
 * "why AIVO changed" timeline (design_handoff_aivo_day_one_intelligence
 * PARENT-TIMELINE-04, web-local self-contained topology).
 *
 * Every row derives from a REAL recorded event (check created, outcome
 * recorded, learner choice, plan composed) and carries what changed (key),
 * why (key + real params), the evidence timestamp, and what did NOT change.
 * No events → `not-enough-evidence`, never an invented history.
 *
 * Scope: authorize(progress:read) + assertCanReadLearner (F-15).
 */
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { assertCanReadLearner } from "@/server/core/scope";
import { getDb } from "@/server/db/client";
import { readPlanChanges } from "@/server/services/adaptive-family/projection";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    return ok(await readPlanChanges(db, auth.actor.tenantId, learnerId, new Date()));
  });
}
