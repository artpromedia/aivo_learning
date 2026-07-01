/**
 * Learner read-scope guard, shared by every learner-record service (IEP, progress, …).
 * Admins are tenant-scoped; parents/caregivers are scoped to learners they guard
 * (guardianIds); teachers/therapists are scoped to their assigned caseload; a
 * learner is scoped to their own record — no cross-relationship leakage (F-15).
 * Centralized so the rule is enforced identically everywhere and audited at the call site.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { learners, learnerTeachers, iepServices, iepProfiles } from "../db/schema";
import { type Actor, isReadScopedRole } from "./rbac";

/**
 * Learner read-scope guard.
 *
 * Tenancy is necessary but NOT sufficient: a same-tenant actor may only read a
 * learner they have a relationship with. The rules, by role:
 *  - parent / caregiver (read-scoped): only learners whose `guardianIds` include them.
 *  - learner: only their own record (`actor.id === learnerId`).
 *  - teacher: only learners on their ACCEPTED `learner_teachers` caseload.
 *  - therapist: only learners on their IEP-service caseload (a service line whose
 *    `providerId` is this therapist), i.e. their assigned learners.
 *  - admin roles (platform/district/school/sped_lead): tenant-scoped by design —
 *    their surfaces are administrative and cover the whole tenant.
 */
export async function assertCanReadLearner(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  const [learner] = await db
    .select()
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  if (!learner) return false;

  if (isReadScopedRole(actor.role)) return (learner.guardianIds ?? []).includes(actor.id);

  switch (actor.role) {
    case "learner":
      // A learner sees only their own record (session userId === learnerId).
      return actor.id === learnerId;
    case "teacher": {
      const [link] = await db
        .select({ id: learnerTeachers.id })
        .from(learnerTeachers)
        .where(
          and(
            eq(learnerTeachers.tenantId, actor.tenantId),
            eq(learnerTeachers.teacherId, actor.id),
            eq(learnerTeachers.learnerId, learnerId),
            eq(learnerTeachers.status, "ACCEPTED"),
          ),
        );
      return Boolean(link);
    }
    case "therapist": {
      // Therapist caseload = learners with an IEP service line delivered by this
      // therapist. Join iep_services (provider) → iep_profiles (learner).
      const [link] = await db
        .select({ id: iepServices.id })
        .from(iepServices)
        .innerJoin(iepProfiles, eq(iepServices.profileId, iepProfiles.id))
        .where(
          and(
            eq(iepServices.tenantId, actor.tenantId),
            eq(iepServices.providerId, actor.id),
            eq(iepProfiles.learnerId, learnerId),
          ),
        );
      return Boolean(link);
    }
    default:
      // Admin roles are tenant-scoped; learner exists in-tenant → allow.
      return true;
  }
}

/**
 * Teacher → learner access for teacher-INITIATED flows (roster, invite-parent, enroll).
 * True only when the signed-in teacher has an ACCEPTED `learner_teachers` link to the
 * learner in their tenant — either district enrollment or a parent invite (Track 1 / 2,
 * see `learner_teachers.source`). This is the stricter, relationship-based guard and is
 * the web mirror of family-svc's roster scoping.
 *
 * As of F-15 this shares the same relationship rule that `assertCanReadLearner`
 * now applies to teachers (ACCEPTED `learner_teachers` link). It remains a
 * distinct, teacher-only entry point for teacher-INITIATED flows (roster,
 * invite-parent, enroll) that never want to fall through to the admin/guardian
 * branches of `assertCanReadLearner`.
 */
export async function teacherCanAccessLearner(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  if (actor.role !== "teacher") return false;
  const [link] = await db
    .select({ id: learnerTeachers.id })
    .from(learnerTeachers)
    .where(
      and(
        eq(learnerTeachers.tenantId, actor.tenantId),
        eq(learnerTeachers.teacherId, actor.id),
        eq(learnerTeachers.learnerId, learnerId),
        eq(learnerTeachers.status, "ACCEPTED"),
      ),
    );
  return Boolean(link);
}
