import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import { deriveBrainProfileChanges } from "@/server/services/brain/changeFeed";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * POST /api/brain/:learnerId/changes/:changeId/ack — acknowledge a structural profile change
 * (wire BC-04). The change contract sets `requiresAck` iff a change is structural; the current
 * derived feed records no structural changes yet, so a valid ack target cannot exist and this
 * handler's job is honest validation: unknown change → 404, non-structural change → 409. When
 * brain-svc lands durable structural change records, the ack write (set ackedAt + audit) slots in
 * here without any client change.
 */
export async function POST(
  _req: Request,
  { params }: { params: Promise<{ learnerId: string; changeId: string }> },
) {
  return guard(async () => {
    const auth = await authorize("brain:write");
    if (auth instanceof NextResponse) return auth;
    const { learnerId, changeId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const changes = await deriveBrainProfileChanges(db, auth.actor, learnerId);
    const change = changes.find((c) => c.id === changeId);
    if (!change) return fail("NOT_FOUND", "No such profile change", 404);
    if (!change.requiresAck) {
      return fail("ACK_NOT_REQUIRED", "This change does not require an acknowledgement", 409);
    }
    if (change.ackedAt) return ok(change);

    // Unreachable until structural change records exist (requiresAck is never true above); the
    // durable ack write lands here with BC-04. Fail closed rather than fake a success.
    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "ack_brain_profile_change",
      resource: `brain/${learnerId}/changes/${changeId}`,
      subjectId: learnerId,
    });
    return fail("NOT_IMPLEMENTED", "Structural change records are not served yet", 501);
  });
}
