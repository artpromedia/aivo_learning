/**
 * POST /api/lesson-shell/homework/intake/:intakeId/reject — mark a local
 * homework intake rejected when the learner changes or discards the prompt (HWI-02).
 */
import { authorize, ok, fail, guard } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { assertCanReadLearner } from "@/server/core/scope";
import { getLocalHomeworkIntake, rejectLocalHomeworkIntake } from "@/server/services/lesson-shell/store";
import { NextResponse } from "next/server";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(_req: Request, { params }: { params: Promise<{ intakeId: string }> }) {
  return guard(async () => {
    const auth = await authorize("learn:participate");
    if (auth instanceof NextResponse) return auth;
    const { intakeId } = await params;
    const db = await getDb();
    const existing = await getLocalHomeworkIntake(db, { tenantId: auth.actor.tenantId, intakeId });
    if (!existing) return fail("NOT_FOUND", "Homework intake not found", 404);
    if (!(await assertCanReadLearner(db, auth.actor, existing.learnerId))) {
      return fail("FORBIDDEN", "No access to this learner", 403);
    }
    const rejected = await rejectLocalHomeworkIntake(db, { tenantId: auth.actor.tenantId, intakeId });
    if (!rejected) return fail("intake_not_pending", "This homework choice has already been made.", 409);
    return ok({ intakeId: rejected.intakeId, status: rejected.status });
  });
}
