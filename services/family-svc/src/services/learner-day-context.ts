import { and, asc, desc, eq, gte, inArray, sql } from "drizzle-orm";
import {
  resolveLearnerCalendar,
  teacherLessonAssignments,
  assignmentCompletionLedger,
  lessonSessions,
  learnerProjects,
  learnerProjectMilestones,
} from "@aivo/db";

/**
 * E2 project work: each ACTIVE project contributes at most its next open
 * milestone under `project-milestone:<projectId>:<milestoneId>` — the same
 * identity and rule as learning-svc's listProjectWorkItems — so the day
 * planner's id merge counts it once and it never doubles as an assignment.
 * Project work is never `required`; unknown minutes stay null.
 */
async function readProjectWork(db: any, learnerId: string, tenantId: string) {
  const active = await db
    .select({ id: learnerProjects.id, title: learnerProjects.title })
    .from(learnerProjects)
    .where(and(eq(learnerProjects.tenantId, tenantId), eq(learnerProjects.learnerId, learnerId), eq(learnerProjects.status, "active")))
    .limit(51);
  if (!active.length) return { items: [], truncated: false };
  const open = await db
    .select()
    .from(learnerProjectMilestones)
    .where(and(inArray(learnerProjectMilestones.projectId, active.slice(0, 50).map((p: any) => p.id)), inArray(learnerProjectMilestones.status, ["planned", "in_progress"])))
    .orderBy(asc(learnerProjectMilestones.position));
  const items = [];
  for (const p of active.slice(0, 50)) {
    const next = open.find((m: any) => m.projectId === p.id);
    if (!next) continue;
    items.push({
      id: `project-milestone:${p.id}:${next.id}`,
      projectId: p.id,
      milestoneId: next.id,
      projectTitle: p.title,
      title: next.title,
      minutes: Number.isInteger(next.estimatedMinutes) && next.estimatedMinutes > 0 ? next.estimatedMinutes : null,
      dueAt: next.dueAt ? new Date(next.dueAt).toISOString() : null,
      required: false,
    });
  }
  return { items, truncated: active.length > 50 };
}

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
  const projectWork = await readProjectWork(db, learnerId, tenantId);
  return {
    version: "learner-day-context/v1",
    learnerId,
    ...calendar,
    asOf: now.toISOString(),
    truncated: assignments.length > 100 || completed.length > 200 || projectWork.truncated,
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
    // Additive (E2): learner project milestones, read model only.
    projectWork: projectWork.items,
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
