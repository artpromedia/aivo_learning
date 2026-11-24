import { NextResponse } from "next/server";
import { authorize, fail, guard } from "@/server/core/http";
import { appendAudit } from "@/server/core/audit";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/** Historic client scores have no authenticated preparation cycle or server-scored run. */
export async function POST(_request: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    if (!auth.actor.tenantId) {
      return fail("FORBIDDEN", "No tenant scope", 403);
    }
    const { learnerId } = await params;
    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "legacy_baseline_route_refused",
      resource: "learner_baseline",
      subjectId: learnerId,
      outcome: "Blocked",
      details: { reason: "BASELINE_ROUTE_RETIRED" },
    });
    return fail("BASELINE_ROUTE_RETIRED", "Open Discovery to start or resume the learner’s server-scored assessment.", 410);
  });
}
