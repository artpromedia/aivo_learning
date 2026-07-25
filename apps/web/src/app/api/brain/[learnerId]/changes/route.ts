import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import { deriveBrainProfileChanges } from "@/server/services/brain/changeFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/brain/:learnerId/changes — the S3 profile-change feed (wire BC-04), derived from the
 * durable brain_state_snapshots history. Scoped + audited; rows only ever reflect recorded events
 * (see services/brain/changeFeed.ts for the honesty rules).
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    const { learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const changes = await deriveBrainProfileChanges(db, auth.actor, learnerId);
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_brain_profile_changes",
      resource: `brain/${learnerId}/changes`,
      subjectId: learnerId,
    });
    return ok(changes);
  });
}
