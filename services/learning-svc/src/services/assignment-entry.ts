import { and, desc, eq } from "drizzle-orm";
import { homeworkIntakes, lessonSessions, teacherLessonAssignments } from "@aivo/db";

/**
 * D05 assignment entry — the SINGLE resolver prepare calls for
 * entrySource: teacher_assigned | homework_upload. Validation failures are
 * typed 409s the client turns into honest states, never a silent bind to a
 * changed or withdrawn objective.
 */

export interface ObjectiveSnapshot {
  standardCode?: string | null;
  skillIds?: string[];
  objectiveText?: string | null;
  curriculumVersionId?: string | null;
  targetGrade?: string | null;
}

export type EntryResolution =
  | { ok: true; assignmentId?: string; assignmentVersion?: number; objective: ObjectiveSnapshot | null; resumeSessionId?: string }
  | { ok: false; status: 404 | 409; code: "assignment_not_found" | "assignment_withdrawn" | "assignment_changed" | "objective_unconfirmed" | "not_in_cohort"; body: Record<string, unknown> };

/** teacher_assigned: cohort check, active check, version check, replay. */
export async function resolveAssignmentEntry(
  db: any,
  args: {
    learnerId: string;
    tenantId: string;
    entrySource: "teacher_assigned" | "homework_upload";
    assignmentId?: string;
    assignmentVersion?: number;
    intakeId?: string;
  },
): Promise<EntryResolution> {
  const { learnerId, tenantId, entrySource } = args;

  if (entrySource === "homework_upload") {
    if (!args.intakeId) {
      return { ok: false, status: 409, code: "objective_unconfirmed", body: { code: "objective_unconfirmed" } };
    }
    const [intake] = await db
      .select()
      .from(homeworkIntakes)
      .where(eq(homeworkIntakes.id, args.intakeId));
    if (!intake || intake.learnerId !== learnerId || intake.tenantId !== tenantId) {
      return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
    }
    if (intake.status !== "confirmed") {
      return { ok: false, status: 409, code: "objective_unconfirmed", body: { code: "objective_unconfirmed" } };
    }
    return { ok: true, objective: (intake.confirmedObjective as ObjectiveSnapshot | null) ?? null };
  }

  if (!args.assignmentId) {
    return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
  }
  const [assignment] = await db
    .select()
    .from(teacherLessonAssignments)
    .where(and(eq(teacherLessonAssignments.id, args.assignmentId), eq(teacherLessonAssignments.tenantId, tenantId)));
  if (!assignment) {
    return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
  }
  const cohort = Array.isArray(assignment.learnerIds) ? (assignment.learnerIds as string[]) : [];
  if (!cohort.includes(learnerId)) {
    return { ok: false, status: 404, code: "not_in_cohort", body: { code: "not_in_cohort" } };
  }
  if (assignment.status === "withdrawn") {
    return { ok: false, status: 409, code: "assignment_withdrawn", body: { code: "assignment_withdrawn" } };
  }
  if (assignment.status !== "active") {
    return { ok: false, status: 404, code: "assignment_not_found", body: { code: "assignment_not_found" } };
  }
  if (typeof args.assignmentVersion === "number" && args.assignmentVersion !== assignment.version) {
    return {
      ok: false,
      status: 409,
      code: "assignment_changed",
      body: { code: "assignment_changed", currentVersion: assignment.version },
    };
  }

  // Deep-link replay / cross-device resume: an OPEN shell session started
  // under this assignment+version for this learner is resumed, never
  // duplicated.
  // R2: search EVERY open session of this learner in this tenant (the old
  // lookup read only the first row, so a learner with another open lesson
  // got a duplicate session instead of the replay), newest first.
  const openSessions = await db
    .select({ id: lessonSessions.id, sessionData: lessonSessions.sessionData })
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.learnerId, learnerId),
        eq(lessonSessions.tenantId, tenantId),
        eq(lessonSessions.status, "IN_PROGRESS"),
      ),
    )
    .orderBy(desc(lessonSessions.startedAt))
    .limit(50);
  const openSession = (openSessions as Array<{ id: string; sessionData: any }>).find(
    (r) =>
      r.sessionData?.lessonShell?.entry?.assignmentId === assignment.id &&
      r.sessionData?.lessonShell?.entry?.assignmentVersion === assignment.version,
  );
  const match = Boolean(openSession);
  if (match) {
    return {
      ok: true,
      assignmentId: assignment.id,
      assignmentVersion: assignment.version,
      objective: (assignment.objectiveSnapshot as ObjectiveSnapshot | null) ?? null,
      resumeSessionId: (openSession as any).id,
    };
  }

  return {
    ok: true,
    assignmentId: assignment.id,
    assignmentVersion: assignment.version,
    objective: (assignment.objectiveSnapshot as ObjectiveSnapshot | null) ?? null,
  };
}
