import { and, desc, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorize, fail, guard, ok } from "@/server/core/http";
import { isAdmin } from "@/server/core/rbac";
import { getDb } from "@/server/db/client";
import { brainStates, brainStateSnapshots } from "@/server/db/schema";
import { assertCanReadLearner } from "@/server/core/scope";
import { appendAudit } from "@/server/core/audit";
import { lastChangeNote } from "@/server/services/brain/changeFeed";
import type { CloneStatus, DistrictLearnerBrainStatus } from "@/lib/brain-clone";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

function statusFor(approvalStatus: string): CloneStatus {
  if (approvalStatus === "approved") return "approved";
  if (approvalStatus === "amended") return "amended";
  return "review_required";
}

/**
 * GET /api/admin/learners/:id/brain-status — the audited R3 drill-down status LINE (wire BC-07):
 * status + revision + a last-change one-liner composed from the durable snapshot history. No
 * insight contents ever travel on this wire; every read is audited.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  return guard(async () => {
    const auth = await authorize("brain:read");
    if (auth instanceof NextResponse) return auth;
    if (!isAdmin(auth.actor.role)) {
      return fail("FORBIDDEN", "District/school administrators only", 403);
    }
    const { id: learnerId } = await params;

    const db = await getDb();
    if (!(await assertCanReadLearner(db, auth.actor, learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }

    const [brain] = await db
      .select()
      .from(brainStates)
      .where(and(eq(brainStates.tenantId, auth.actor.tenantId), eq(brainStates.learnerId, learnerId)))
      .limit(1);

    await appendAudit(db, {
      tenantId: auth.actor.tenantId,
      actorId: auth.actor.id,
      actorRole: auth.actor.role,
      action: "view_learner_brain_status",
      resource: `admin/learners/${learnerId}/brain-status`,
      subjectId: learnerId,
    });

    if (!brain) return ok(null); // no Learning Brain built yet — honest empty

    const snapshots = await db
      .select({ trigger: brainStateSnapshots.trigger, createdAt: brainStateSnapshots.createdAt })
      .from(brainStateSnapshots)
      .where(and(eq(brainStateSnapshots.tenantId, auth.actor.tenantId), eq(brainStateSnapshots.learnerId, learnerId)))
      .orderBy(desc(brainStateSnapshots.createdAt))
      .limit(10);

    const status: DistrictLearnerBrainStatus = {
      learnerId,
      status: statusFor(brain.approvalStatus),
      revision: brain.version,
      lastChangeNote: lastChangeNote(snapshots),
      reviewState:
        brain.approvalStatus === "pending_parent_review" ? "waiting on family review" : undefined,
    };
    return ok(status);
  });
}
