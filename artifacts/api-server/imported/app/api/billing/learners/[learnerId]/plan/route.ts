/**
 * GET /api/billing/learners/:learnerId/plan — web-local per-learner plan read.
 *
 * The self-contained-topology counterpart of billing-svc's learner plan route: serves the SAME
 * `LearnerPlanInfo` shape from the local `learner_plan_assignments` entitlement (maintained by the
 * `billing.plan.activated` chain off real, webhook-confirmed payments). A learner without an active
 * assignment is truthfully on Free — never a fabricated paid state. Guardian/tenant scoped.
 */
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import {
  scopeLocalLearner,
  loadLocalAssignment,
  toLearnerPlanInfo,
} from "@/server/services/billing/learnerPlanReads";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;
    const db = await getDb();

    const learner = await scopeLocalLearner(db, auth.actor, learnerId);
    if (!learner) return fail("NOT_FOUND", "Learner not found", 404);

    const assignment = await loadLocalAssignment(db, auth.actor.tenantId, learnerId);
    return ok(toLearnerPlanInfo(learnerId, assignment));
  });
}
