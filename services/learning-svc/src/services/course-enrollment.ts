/**
 * The courses a learner is enrolled in, for the scored-lesson serving gate
 * (C8, C24): a course-scoped scored lesson is offered only to a learner
 * enrolled in one of its named courses.
 *
 * Two sources, both authoritative and both already on the request:
 *   - the canonical instructional target's course (`curriculum.courseName`
 *     and `courseCode`), which the curriculum resolver reads from the
 *     learner's class assignment;
 *   - the learner's active classroom enrollments (`classroom_enrollments`
 *     with no `removed_at`), by the classroom's subject and name.
 * A read failure leaves only the target's course: the gate then withholds a
 * course-scoped lesson rather than guessing an enrollment. Names only; no
 * learner text.
 */
import { and, eq, isNull } from "drizzle-orm";
import { classroomEnrollments, classrooms } from "@aivo/db";

export async function learnerEnrolledCourses(
  db: any,
  args: { tenantId: string; learnerId: string; target: { curriculum: { courseName: string | null; courseCode: string | null } } | null },
): Promise<string[]> {
  const names = new Set<string>();
  const add = (value: unknown) => {
    if (typeof value === "string" && value.trim()) names.add(value.trim());
  };
  add(args.target?.curriculum.courseName);
  add(args.target?.curriculum.courseCode);
  try {
    const rows: Array<{ subject: string | null; name: string | null }> = await db
      .select({ subject: classrooms.subject, name: classrooms.name })
      .from(classroomEnrollments)
      .innerJoin(classrooms, eq(classrooms.id, classroomEnrollments.classroomId))
      .where(and(eq(classroomEnrollments.learnerId, args.learnerId), eq(classrooms.tenantId, args.tenantId), isNull(classroomEnrollments.removedAt)));
    for (const row of rows) {
      add(row.subject);
      add(row.name);
    }
  } catch {
    // Unreadable roster: no enrollment is assumed.
  }
  return [...names];
}
