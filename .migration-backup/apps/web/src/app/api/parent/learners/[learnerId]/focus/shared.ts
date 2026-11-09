/**
 * Guardian scoping for the parent Focus routes. Parents/caregivers do NOT
 * hold device:manage — every Focus surface here is keyed on the learner's
 * guardianIds instead (the app/api/parent/learners/[learnerId]/pin pattern):
 * the actor must be a listed guardian of the learner in their own tenant,
 * and a miss answers 404 (existence is not revealed).
 */
import { and, arrayContains, eq } from "drizzle-orm";
import type { Db } from "@/server/db/client";
import * as s from "@/server/db/schema";
import type { Actor } from "@/server/core/rbac";

export async function scopeGuardianLearner(
  db: Db,
  actor: Actor,
  learnerId: string,
): Promise<{ id: string; firstName: string; lastName: string } | null> {
  const [learner] = await db
    .select({ id: s.learners.id, firstName: s.learners.firstName, lastName: s.learners.lastName })
    .from(s.learners)
    .where(
      and(
        eq(s.learners.id, learnerId),
        eq(s.learners.tenantId, actor.tenantId),
        arrayContains(s.learners.guardianIds, [actor.id]),
      ),
    );
  return learner ?? null;
}
