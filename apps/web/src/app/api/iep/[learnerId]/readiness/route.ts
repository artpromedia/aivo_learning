import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getReadinessReport, evaluateReadiness } from "@/server/services/iep/readiness";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { assertCanReadLearner, scopeActorToLearner } from "@/server/core/scope";
import { assertLegacyIepWritesAllowed } from "@/server/services/iep/cutover";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** GET /api/iep/:learnerId/readiness — the evidence-readiness checklist (no side effects beyond idempotent evaluation). */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    return ok(await getReadinessReport(db, actor.tenantId, learnerId));
  });
}

/** POST /api/iep/:learnerId/readiness — force a re-evaluation (staff action; creates the workflow head when missing). */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    // evaluateReadiness is ALSO the read route's engine (GET above,
    // createProfile:false) so the guard cannot
    // live inside that shared function — only THIS force-re-evaluate /
    // create-workflow-head write is retired on cutover.
    const db = await getDb();
    const { learnerId } = await params;
    const actor = await scopeActorToLearner(db, auth.actor, learnerId);
    await assertLegacyIepWritesAllowed(actor.tenantId, "POST /api/iep/plans/:planId/activate");
    if (!(await assertCanReadLearner(db, actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    try {
      return ok(await evaluateReadiness(db, actor.tenantId, learnerId, { sourceEvent: `manual:${actor.id}` }));
    } catch (err) {
      return iepDomainResponse(err) ?? Promise.reject(err);
    }
  });
}
