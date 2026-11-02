/**
 * Round 2 / R follow-up — a released family survives a district suspension.
 *
 * A learner released from the district (left / graduated) stays in the
 * district tenant (the tenant move is out of scope — see
 * docs/redesign/round2/r-learner-release.md), and so does the parent's
 * account. Suspending the district tenant must not cut that family off: the
 * district no longer holds the learner, the parent keeps the learner and its
 * history, and may be paying for it.
 *
 * `releasedFamilyExemption` answers ONE question for the doors that enforce a
 * tenant suspension: is this user a member of a family that the district has
 * fully released? Exactly two shapes qualify, both in the user's HOME tenant:
 *
 *   - a PARENT who is guardian (learners.parent_id, or an ACCEPTED/ACTIVE
 *     learner_parents seat) of at least one learner in the tenant, where
 *     EVERY learner they are guardian of in that tenant is released. A
 *     parent with even one enrolled child stays suspended with the district;
 *   - the LEARNER account of a released learner.
 *
 * Nobody else is exempt: staff, admins and caregivers keep the suspension.
 * The exemption grants nothing new — the user gets back exactly what their
 * account already authorizes, which for these users is family access to
 * released learners only (school and district authority over a released
 * learner is refused by the shared resolver).
 */
import { and, eq, inArray, or, sql } from "drizzle-orm";
import { learnerParents, learners, users } from "@aivo/db";

const GUARDIAN_SEAT_STATUSES = ["ACCEPTED", "ACTIVE"];

/**
 * SQL condition on `users`: the user is NOT a parent whose children in the
 * district `tid` are all released. A parent with at least one enrolled child
 * (primary or ACCEPTED/ACTIVE co-parent seat) passes, and so does a parent
 * with no linked child yet (invited, not linked). Used by the district
 * families list, the district parent count and the parent-seat pre-check.
 */
export function notFullyReleasedParent(tid: string) {
  const guardianOf = sql`(gl.parent_id = ${users.id}
      OR gl.id IN (SELECT lp.learner_id FROM learner_parents lp
                    WHERE lp.user_id = ${users.id} AND lp.status IN ('ACCEPTED','ACTIVE')))`;
  return sql`NOT (
    EXISTS (SELECT 1 FROM learners gl WHERE gl.tenant_id = ${tid} AND ${guardianOf})
    AND NOT EXISTS (
      SELECT 1 FROM learners gl
       WHERE gl.tenant_id = ${tid} AND gl.district_released_at IS NULL AND ${guardianOf}
    )
  )`;
}

export interface ReleasedFamilyUser {
  id: string;
  role: string | null | undefined;
  tenantId: string | null | undefined;
}

export async function releasedFamilyExemption(db: any, user: ReleasedFamilyUser): Promise<boolean> {
  if (!user?.id || !user.tenantId) return false;
  const role = String(user.role ?? "").toUpperCase();

  if (role === "LEARNER") {
    const [row] = await db
      .select({ releasedAt: learners.districtReleasedAt })
      .from(learners)
      .where(and(eq(learners.userId, user.id), eq(learners.tenantId, user.tenantId)))
      .limit(1);
    return Boolean(row?.releasedAt);
  }

  if (role !== "PARENT") return false;

  const seatLearnerIds = db
    .select({ id: learnerParents.learnerId })
    .from(learnerParents)
    .where(and(eq(learnerParents.userId, user.id), inArray(learnerParents.status, GUARDIAN_SEAT_STATUSES)));
  const [row] = await db
    .select({
      total: sql<number>`count(*)::int`,
      released: sql<number>`count(${learners.districtReleasedAt})::int`,
    })
    .from(learners)
    .where(
      and(
        eq(learners.tenantId, user.tenantId),
        or(eq(learners.parentId, user.id), inArray(learners.id, seatLearnerIds)),
      ),
    );
  const total = Number(row?.total ?? 0);
  return total > 0 && Number(row?.released ?? 0) === total;
}
