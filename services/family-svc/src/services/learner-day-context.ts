import { and, desc, eq, gte, sql } from "drizzle-orm";
import {
  resolveLearnerCalendar,
  teacherLessonAssignments,
  assignmentCompletionLedger,
  lessonSessions,
} from "@aivo/db";

/** Read model only. Assignment versions/deadlines remain with learning-svc. */
export async function readLearnerDayContext(
  db: any,
  learnerId: string,
  tenantId: string,
  now = new Date(),
) {
  const calendar = await resolveLearnerCalendar(db, learnerId);
  const assignments = await db
    .select()
    .from(teacherLessonAssignments)
    .where(
      and(
        eq(teacherLessonAssignments.tenantId, tenantId),
        eq(teacherLessonAssignments.status, "active"),
        sql`NOT EXISTS (SELECT 1 FROM ${assignmentCompletionLedger} WHERE ${assignmentCompletionLedger.assignmentId} = ${teacherLessonAssignments.id} AND ${assignmentCompletionLedger.assignmentVersion} = ${teacherLessonAssignments.version} AND ${assignmentCompletionLedger.learnerId} = ${learnerId} AND ${assignmentCompletionLedger.tenantId} = ${tenantId} AND ${assignmentCompletionLedger.total} > 0 AND ${assignmentCompletionLedger.answered} >= ${assignmentCompletionLedger.total})`,
        sql`${teacherLessonAssignments.learnerIds} @> ${JSON.stringify([learnerId])}::jsonb`,
      ),
    )
    .orderBy(desc(teacherLessonAssignments.updatedAt))
    .limit(101);
  const completed = await db
    .select()
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.tenantId, tenantId),
        eq(lessonSessions.learnerId, learnerId),
        gte(
          lessonSessions.completedAt,
          new Date(now.getTime() - 48 * 3_600_000),
        ),
      ),
    )
    .orderBy(desc(lessonSessions.completedAt))
    .limit(201);
  return {
    version: "learner-day-context/v1",
    learnerId,
    ...calendar,
    asOf: now.toISOString(),
    truncated: assignments.length > 100 || completed.length > 200,
    assignments: assignments.slice(0, 100).map((a: any) => ({
      id: `assignment:${a.id}:${a.version}`,
      assignmentId: a.id,
      version: a.version,
      title: a.title,
      subject: a.subject,
      objectiveSnapshot: a.objectiveSnapshot,
      dueAt: a.dueAt?.toISOString() ?? null,
      minutes:
        Number.isFinite(a.metadata?.estimatedMinutes) &&
        a.metadata.estimatedMinutes > 0
          ? a.metadata.estimatedMinutes
          : null,
      // Completing related practice never erases this school's obligation.
      required: true,
    })),
    completed: completed
      .slice(0, 200)
      .map((s: any) => ({
        id: s.id,
        completedAt: s.completedAt?.toISOString(),
        minutes:
          Number.isFinite(s.durationSeconds) && s.durationSeconds > 0
            ? s.durationSeconds / 60
            : null,
      })),
  };
}
