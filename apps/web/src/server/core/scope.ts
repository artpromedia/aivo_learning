/**
 * Learner read-scope guard, shared by every learner-record service (IEP, progress, …).
 * Staff/admin are tenant-scoped; parents/caregivers are scoped to learners they guard
 * (guardianIds) — no cross-guardian leakage. Centralized so the rule is enforced identically
 * everywhere and audited at the call site.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../db/client";
import { learners, learnerTeachers } from "../db/schema";
import { type Actor, isReadScopedRole } from "./rbac";

export async function assertCanReadLearner(db: Db, actor: Actor, learnerId: string): Promise<boolean> {
  const [learner] = await db
    .select()
    .from(learners)
    .where(and(eq(learners.tenantId, actor.tenantId), eq(learners.id, learnerId)));
  if (!learner) return false;
  if (isReadScopedRole(actor.role)) return (learner.guardianIds ?? []).includes(actor.id);
  return true;
}

/**
 * Teacher → learner access for teacher-INITIATED flows (roster, invite-parent, enroll).
 * True only when the signed-in teacher has an ACCEPTED `learner_teachers` link to the
 * learner in their tenant — either district enrollment or a parent invite (Track 1 / 2,
 * see `learner_teachers.source`). This is the stricter, relationship-based guard and is
 * the web mirror of family-svc's roster scoping.
 *
 * It is intentionally SEPARATE from `assertCanReadLearner`: the enterprise (staff)
 * IEP/progress surfaces treat a teacher as tenant-caseload-scoped by design, whereas the
 * new teacher surfaces must be limited to exactly the learners the teacher is entitled to.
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
