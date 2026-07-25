import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { getReadinessReport, evaluateReadiness } from "@/server/services/iep/readiness";
import { iepDomainResponse } from "@/server/services/iep/httpErrors";
import { assertCanReadLearner } from "@/server/core/scope";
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
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    return ok(await getReadinessReport(db, auth.actor.tenantId, learnerId));
  });
}

/** POST /api/iep/:learnerId/readiness — force a re-evaluation (staff action; creates the workflow head when missing). */
export async function POST(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("iep:write");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) return fail("FORBIDDEN", "No authorized relationship to this learner", 403);
    try {
      return ok(await evaluateReadiness(db, auth.actor.tenantId, learnerId, { sourceEvent: `manual:${auth.actor.id}` }));
    } catch (err) {
      return iepDomainResponse(err) ?? Promise.reject(err);
    }
  });
}
