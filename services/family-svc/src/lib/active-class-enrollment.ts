import { and, eq, isNull, lte, or } from "drizzle-orm";
import { classroomEnrollments, classrooms, learners } from "@aivo/db";

/** Only for reads joining both classrooms and learners. Parent invites are a separate authority. */
export function activeClassEnrollment() {
  return and(
    isNull(classroomEnrollments.removedAt),
    lte(classroomEnrollments.enrolledAt, new Date()),
    eq(learners.tenantId, classrooms.tenantId),
    or(isNull(learners.schoolId), eq(learners.schoolId, classrooms.schoolId)),
  );
}
