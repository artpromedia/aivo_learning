/**
 * E3 classroom authority (classroom-live/v1).
 *
 * Authority for a class is derived from the canonical roster owners on EVERY
 * call — never from a client-supplied classId, teacherId or a previously
 * selected class:
 *
 *   lead       classrooms.teacher_id = caller (teacher of record)
 *   co_teacher an ACTIVE classroom_co_teachers row (written only under
 *              school-admin scope; removal ends authority immediately)
 *
 * The classroom must belong to the caller's tenant; anything else reads as
 * 404 `classroom_not_found` so a foreign class's existence never leaks.
 * Roster membership starts at enrollment, ends on removal, and follows
 * the classroom tenant and the learner’s current school when known.
 */
import { and, eq, inArray, isNull, lte, or, sql } from "drizzle-orm";
import { classroomCoTeachers, classroomEnrollments, classrooms, learners } from "@aivo/db";
import type { Caller } from "../../lib/learning-experience.js";
import { UUID_RE } from "../../lib/learning-experience.js";

export type ClassroomRole = "lead" | "co_teacher";

export interface ClassroomRow {
  id: string;
  tenantId: string;
  schoolId: string;
  name: string;
  subject: string | null;
  gradeLevel: string | null;
  teacherId: string | null;
}

export type ClassroomAuthority =
  | { ok: true; classroom: ClassroomRow; role: ClassroomRole }
  | { ok: false; status: 404 | 403; code: "classroom_not_found" | "not_class_teacher"; classroom?: ClassroomRow };

export async function loadClassroom(db: any, classroomId: string): Promise<ClassroomRow | null> {
  if (!UUID_RE.test(classroomId)) return null;
  const [row] = await db
    .select({
      id: classrooms.id,
      tenantId: classrooms.tenantId,
      schoolId: classrooms.schoolId,
      name: classrooms.name,
      subject: classrooms.subject,
      gradeLevel: classrooms.gradeLevel,
      teacherId: classrooms.teacherId,
    })
    .from(classrooms)
    .where(eq(classrooms.id, classroomId))
    .limit(1);
  return row ?? null;
}

/** Lead (teacher of record) or active co-teacher of `classroomId`, tenant-matched. */
export async function resolveClassroomAuthority(db: any, caller: Caller, classroomId: string): Promise<ClassroomAuthority> {
  const classroom = await loadClassroom(db, classroomId);
  if (!classroom || caller.isService || !caller.tenantId || classroom.tenantId !== caller.tenantId) {
    return { ok: false, status: 404, code: "classroom_not_found" };
  }
  if (classroom.teacherId && classroom.teacherId === caller.sub) return { ok: true, classroom, role: "lead" };
  const [co] = await db
    .select({ id: classroomCoTeachers.id })
    .from(classroomCoTeachers)
    .where(
      and(
        eq(classroomCoTeachers.classroomId, classroom.id),
        eq(classroomCoTeachers.userId, caller.sub),
        eq(classroomCoTeachers.status, "active"),
        eq(classroomCoTeachers.tenantId, classroom.tenantId),
      ),
    )
    .limit(1);
  if (co) return { ok: true, classroom, role: "co_teacher" };
  return { ok: false, status: 403, code: "not_class_teacher", classroom };
}

/** Every class the caller leads or co-teaches in their own tenant (multi-class scope). */
export async function listTeacherClassrooms(db: any, caller: Caller): Promise<Array<ClassroomRow & { role: ClassroomRole }>> {
  if (caller.isService || !caller.tenantId) return [];
  const coRows = await db
    .select({ classroomId: classroomCoTeachers.classroomId })
    .from(classroomCoTeachers)
    .where(
      and(
        eq(classroomCoTeachers.userId, caller.sub),
        eq(classroomCoTeachers.status, "active"),
        eq(classroomCoTeachers.tenantId, caller.tenantId),
      ),
    );
  const coIds = coRows.map((r: { classroomId: string }) => r.classroomId);
  const rows: ClassroomRow[] = await db
    .select({
      id: classrooms.id,
      tenantId: classrooms.tenantId,
      schoolId: classrooms.schoolId,
      name: classrooms.name,
      subject: classrooms.subject,
      gradeLevel: classrooms.gradeLevel,
      teacherId: classrooms.teacherId,
    })
    .from(classrooms)
    .where(
      and(
        eq(classrooms.tenantId, caller.tenantId),
        coIds.length ? or(eq(classrooms.teacherId, caller.sub), inArray(classrooms.id, coIds)) : eq(classrooms.teacherId, caller.sub),
      ),
    );
  return rows.map((c) => ({ ...c, role: c.teacherId === caller.sub ? ("lead" as const) : ("co_teacher" as const) }));
}

export interface RosterLearner {
  learnerId: string;
  displayName: string;
  enrolledAt: Date;
}

// Use one condition for counts, command delivery, joins and assignment
// targeting. A scheduled enrollment must not grant early access.
function currentEnrollment() {
  return and(
    isNull(classroomEnrollments.removedAt),
    lte(classroomEnrollments.enrolledAt, new Date()),
    eq(learners.tenantId, classrooms.tenantId),
    or(isNull(learners.schoolId), eq(learners.schoolId, classrooms.schoolId)),
  );
}

/** Active roster: enrollment not removed, learner in the classroom's tenant. */
export async function classroomRoster(db: any, classroom: ClassroomRow): Promise<RosterLearner[]> {
  const rows = await db
    .select({ learnerId: learners.id, displayName: learners.name, enrolledAt: classroomEnrollments.enrolledAt })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .innerJoin(learners, eq(classroomEnrollments.learnerId, learners.id))
    .where(
      and(
        eq(classroomEnrollments.classroomId, classroom.id),
        currentEnrollment(),
        eq(learners.tenantId, classroom.tenantId),
      ),
    )
    .orderBy(learners.name);
  return rows;
}

export async function rosterCounts(db: any, classroomIds: string[]): Promise<Map<string, number>> {
  if (!classroomIds.length) return new Map();
  const rows = await db
    .select({ classroomId: classroomEnrollments.classroomId, n: sql<number>`count(*)::int` })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .innerJoin(learners, eq(classroomEnrollments.learnerId, learners.id))
    .where(and(inArray(classroomEnrollments.classroomId, classroomIds), currentEnrollment()))
    .groupBy(classroomEnrollments.classroomId);
  return new Map(rows.map((r: { classroomId: string; n: number }) => [r.classroomId, Number(r.n)]));
}

/** Whether `learnerId` holds an ACTIVE enrollment in the class (same tenant). */
export async function assertLearnerInClass(db: any, classroom: ClassroomRow, learnerId: string): Promise<boolean> {
  if (!UUID_RE.test(learnerId)) return false;
  const [row] = await db
    .select({ id: classroomEnrollments.id })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .innerJoin(learners, eq(classroomEnrollments.learnerId, learners.id))
    .where(
      and(
        eq(classroomEnrollments.classroomId, classroom.id),
        eq(classroomEnrollments.learnerId, learnerId),
        currentEnrollment(),
        eq(learners.tenantId, classroom.tenantId),
      ),
    )
    .limit(1);
  return Boolean(row);
}

/** Learner ids (subset of `learnerIds`) actively enrolled in the class. */
export async function enrolledSubset(db: any, classroom: ClassroomRow, learnerIds: string[]): Promise<Set<string>> {
  const ids = learnerIds.filter((id) => UUID_RE.test(id));
  if (!ids.length) return new Set();
  const rows = await db
    .select({ learnerId: classroomEnrollments.learnerId })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .innerJoin(learners, eq(classroomEnrollments.learnerId, learners.id))
    .where(
      and(
        eq(classroomEnrollments.classroomId, classroom.id),
        inArray(classroomEnrollments.learnerId, ids),
        currentEnrollment(),
        eq(learners.tenantId, classroom.tenantId),
      ),
    );
  return new Set(rows.map((r: { learnerId: string }) => r.learnerId));
}

/**
 * Learner ids a teacher may assign: an active enrollment in any class the
 * caller leads or co-teaches. (Per-learner teacher relationships are checked
 * by the caller through resolveLearnerAccess.)
 */
export async function learnersInCallerClasses(db: any, caller: Caller, learnerIds: string[]): Promise<Set<string>> {
  const classes = await listTeacherClassrooms(db, caller);
  const ids = learnerIds.filter((id) => UUID_RE.test(id));
  if (!classes.length || !ids.length) return new Set();
  const rows = await db
    .select({ learnerId: classroomEnrollments.learnerId })
    .from(classroomEnrollments)
    .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
    .innerJoin(learners, eq(classroomEnrollments.learnerId, learners.id))
    .where(
      and(
        inArray(
          classroomEnrollments.classroomId,
          classes.map((c) => c.id),
        ),
        inArray(classroomEnrollments.learnerId, ids),
        currentEnrollment(),
        eq(learners.tenantId, caller.tenantId!),
      ),
    );
  return new Set(rows.map((r: { learnerId: string }) => r.learnerId));
}

/** Active co-teacher user ids of a class (assignment-owner check for live sessions). */
export async function activeCoTeacherIds(db: any, classroom: ClassroomRow): Promise<string[]> {
  const rows = await db
    .select({ userId: classroomCoTeachers.userId })
    .from(classroomCoTeachers)
    .where(and(
      eq(classroomCoTeachers.classroomId, classroom.id),
      eq(classroomCoTeachers.tenantId, classroom.tenantId),
      eq(classroomCoTeachers.status, "active"),
    ));
  return rows.map((r: { userId: string }) => r.userId);
}
