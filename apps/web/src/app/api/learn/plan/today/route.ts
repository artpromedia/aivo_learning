/**
 * GET /api/learn/plan/today — the learner's Today Plan
 * (design_handoff_aivo_day_one_intelligence LEARNER-TODAY-01, backend dep 1,
 * web-local self-contained topology).
 *
 * Composes a deterministic plan from REAL local sources (in-progress lesson
 * session, due retention checks, unlocked tutors, the calm surface) and
 * answers an adaptive SourceEnvelope inside the house Result transport.
 *
 * Scope: learner self only (F-15) — the learner id comes from the session
 * actor, never from the request. Adults read learner progress through the
 * existing family/teacher projections, not this surface.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { readTodayPlan } from "@/server/services/adaptive-plan/composer";
import { TodayTasksVMSchema } from "@aivo/tutor-surface-protocol";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET() {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    if (auth.actor.role !== "learner") {
      return fail("FORBIDDEN", "The Today Plan is a learner surface", 403);
    }
    const db = await getDb();
    const { plan } = await readTodayPlan(db, auth.actor, new Date());
    return ok({ state: plan.sourceState, data: { ...plan, todayTasks: TodayTasksVMSchema.parse(plan.todayTasks) }, asOf: plan.asOf });
  });
}
