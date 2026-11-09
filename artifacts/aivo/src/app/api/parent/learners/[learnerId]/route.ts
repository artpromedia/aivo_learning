import { and, arrayContains, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles } from "@/server/db/schema";
import { toLearnerDto } from "@/server/services/family/learner-dto";
import { resolveSetupState, setupComplete } from "@/server/services/family/setup-state";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

/**
 * GET /api/parent/learners/:learnerId — guardian-scoped learner detail from the
 * local web-BFF roster. This is the local counterpart of family-svc's learner
 * detail read: a learner provisioned through the web BFF may not exist in
 * family-svc yet, and without this route the profile layout (and every tab
 * under it) had no way to resolve the learner's real record. Scope: the row
 * must belong to the caller's tenant AND list the caller as a guardian —
 * except the F-15 learner-self branch: a signed-in learner may GET their OWN
 * record (their support profile and grade band drive the learner-surface
 * presentation contract), and only their own.
 */
export async function GET(_req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
  return guard(async () => {
    const auth = await authorizeLearnerRead("progress:read");
    if (auth instanceof NextResponse) return auth;
    const db = await getDb();
    const { learnerId } = await params;

    if (auth.actor.role === "learner" && auth.actor.id !== learnerId) {
      // F-15: a learner reads only their own record; existence stays hidden.
      return fail("NOT_FOUND", "Learner not found", 404);
    }
    const scopeConditions = [
      eq(learners.id, learnerId),
      eq(learners.tenantId, auth.actor.tenantId),
      ...(auth.actor.role === "learner" ? [] : [arrayContains(learners.guardianIds, [auth.actor.id])]),
    ];
    const [row] = await db
      .select()
      .from(learners)
      .where(and(...scopeConditions))
      .limit(1);
    if (!row) return fail("NOT_FOUND", "Learner not found", 404);

    const [iep] = await db
      .select({ learnerId: iepProfiles.learnerId })
      .from(iepProfiles)
      .where(and(
        eq(iepProfiles.tenantId, auth.actor.tenantId),
        eq(iepProfiles.status, "active"),
        eq(iepProfiles.learnerId, learnerId),
      ))
      .limit(1);
    const setup = await resolveSetupState(db, auth.actor.tenantId, [learnerId]);

    return ok(
      toLearnerDto(row, { hasIep: Boolean(iep), setupComplete: setupComplete(setup, learnerId) }),
    );
  });
}
