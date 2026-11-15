import { and, arrayContains, eq } from "drizzle-orm";
import { NextResponse } from "next/server";
import { authorizeLearnerRead, fail, guard, ok } from "@/server/core/http";
import { getDb } from "@/server/db/client";
import { learners, iepProfiles } from "@/server/db/schema";
import { toLearnerDto } from "@/server/services/family/learner-dto";
import { LEARNER_READ_BACK_CANONICAL, LEARNER_READ_BACK_PARAM } from "@/lib/family/learner-read-back";
import { mayWriteLocalMirror, readCanonicalPlacements, refreshLocalPlacement } from "@/server/services/family/canonical-placement-sync";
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
 *
 * Canonical read-back (O30). Child settings saves to identity-svc only, so
 * the local row keeps the grade, age and name it had before a save. Right
 * after a save that landed, child settings asks this route ONCE with
 * `?readBack=canonical`: the row is then brought up to date from
 * identity-svc (the roster's read-back, same tenant-and-parent scope,
 * written unless the session is read-only, fail-soft to the stored row)
 * before the DTO is built, and the profile header that is rendered next
 * reads the updated row. Any other request (a plain render) reads the local
 * row only and never calls identity-svc: a change made on another device
 * shows on the next roster read. The flag only ever adds that one read;
 * the scope above is applied first.
 */
export async function GET(req: Request, { params }: { params: Promise<{ learnerId: string }> }) {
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

    let placed = row;
    if (auth.actor.role === "parent" && new URL(req.url).searchParams.get(LEARNER_READ_BACK_PARAM) === LEARNER_READ_BACK_CANONICAL) {
      const canonical = await readCanonicalPlacements(auth.actor);
      if (canonical) {
        const [refreshed] = await refreshLocalPlacement(db, auth.actor, [row], canonical, {
          persist: await mayWriteLocalMirror(),
        });
        placed = refreshed ?? row;
      }
    }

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
      toLearnerDto(placed, { hasIep: Boolean(iep), setupComplete: setupComplete(setup, learnerId) }),
    );
  });
}
