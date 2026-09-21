/**
 * Server-side resolution of who may participate in a learner-scoped message
 * thread (A03).
 *
 * Thread creation must ESTABLISH care-team authority for the learner and the
 * supplied recipients — a client-chosen participant list is never trusted. We
 * derive the allowed set from the learner's CURRENT relationships (guardians,
 * co-parents, ACCEPTED teachers/caregivers/therapists, ACCEPTED access grants,
 * active district caseload) plus the learner themself. Membership resolves
 * cross-tenant (a caregiver's tenant is not always the learner's), so this
 * reads the relationship tables directly rather than keying on tenant equality.
 */
import { and, eq, inArray } from "drizzle-orm";
import {
  learners,
  learnerParents,
  learnerTeachers,
  learnerCaregivers,
  learnerTherapists,
  learnerAccessGrants,
  caseloadAssignments,
} from "@aivo/db";

/**
 * The set of user ids permitted on a thread ABOUT `learnerId`. Empty when the
 * learner does not exist (fail-closed). Includes the learner's own user id so
 * their care team can contact them; excludes everyone with no live
 * relationship.
 */
export async function allowedThreadParticipants(db: any, learnerId: string): Promise<Set<string>> {
  const allowed = new Set<string>();
  const [learner] = await db
    .select({ parentId: learners.parentId, userId: learners.userId })
    .from(learners)
    .where(eq(learners.id, learnerId))
    .limit(1);
  if (!learner) return allowed;
  if (learner.parentId) allowed.add(learner.parentId);
  if (learner.userId) allowed.add(learner.userId);

  const add = (rows: Array<{ userId: string | null }>) => {
    for (const r of rows) if (r.userId) allowed.add(r.userId);
  };

  add(
    await db
      .select({ userId: learnerParents.userId })
      .from(learnerParents)
      .where(and(eq(learnerParents.learnerId, learnerId), inArray(learnerParents.status, ["ACCEPTED", "ACTIVE"]))),
  );
  add(
    await db
      .select({ userId: learnerTeachers.teacherUserId })
      .from(learnerTeachers)
      .where(and(eq(learnerTeachers.learnerId, learnerId), eq(learnerTeachers.status, "ACCEPTED"))),
  );
  add(
    await db
      .select({ userId: learnerCaregivers.caregiverUserId })
      .from(learnerCaregivers)
      .where(and(eq(learnerCaregivers.learnerId, learnerId), eq(learnerCaregivers.status, "ACCEPTED"))),
  );
  add(
    await db
      .select({ userId: learnerTherapists.therapistUserId })
      .from(learnerTherapists)
      .where(and(eq(learnerTherapists.learnerId, learnerId), eq(learnerTherapists.status, "ACCEPTED"))),
  );
  add(
    await db
      .select({ userId: learnerAccessGrants.userId })
      .from(learnerAccessGrants)
      .where(and(eq(learnerAccessGrants.learnerId, learnerId), eq(learnerAccessGrants.status, "ACCEPTED"))),
  );
  add(
    await db
      .select({ userId: caseloadAssignments.therapistUserId })
      .from(caseloadAssignments)
      .where(and(eq(caseloadAssignments.learnerId, learnerId), eq(caseloadAssignments.status, "active"))),
  );

  return allowed;
}
