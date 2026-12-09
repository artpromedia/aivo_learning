/**
 * today-resume/v1 for an aivo.lesson.v1 studio session (order LS-3, CR-C).
 *
 * A studio session is a `lesson_sessions` row whose `session_data.format` is
 * LESSON_STUDIO_V1. Today is told the step the server's journey cursor is on
 * (its child occurrence id is the `stepId`), that step's saved revision,
 * when it was saved and whether a hint was used. The journey document is
 * the authority; this is the pointer Today shows. `contentChanged` is true
 * when the session's generation is no longer the one its occurrence serves
 * (a superseded generation: the client gets `stale_generation`) or the
 * learner's approved profile pin moved (`profile_revision_changed`). The
 * saved work is described by nothing but its revision: no part kinds, no
 * text.
 */
import { and, eq } from "drizzle-orm";
import { lessonStudioAssignments, lessonStudioGenerations } from "@aivo/db";
import { LESSON_STUDIO_FORMAT } from "@aivo/lesson-studio";
import { TODAY_RESUME_CONTRACT_VERSION, TodayResumeSourceSessionSchema, type TodayResumeSource } from "@aivo/tutor-surface-protocol";
import type { StudioSessionData } from "./lesson-studio-generation.js";
import { resolveStudioPlan, type StudioAssignmentRow } from "./lesson-studio-plan.js";
import { ledgerOf } from "./lesson-studio-work.js";

export function isStudioSessionData(data: unknown): data is StudioSessionData {
  return !!data && typeof data === "object" && (data as { format?: unknown }).format === LESSON_STUDIO_FORMAT && typeof (data as { studio?: unknown }).studio === "object";
}

/** The Today resume source entry of one in-progress studio session, or null when it has nothing to resume. */
export async function studioTodayResumeEntry(
  db: any,
  scope: { tenantId: string; learnerId: string },
  row: { id: string; sessionData: unknown; startedAt: Date | null; taskOccurrenceId?: string | null },
  now: Date,
): Promise<TodayResumeSource["sessions"][number] | null> {
  if (!isStudioSessionData(row.sessionData)) return null;
  const studio = row.sessionData.studio;
  if (studio.completedAt || studio.cursor.complete) return null;
  const [assignment] = (await db
    .select()
    .from(lessonStudioAssignments)
    .where(and(eq(lessonStudioAssignments.id, studio.assignmentRowId), eq(lessonStudioAssignments.tenantId, scope.tenantId), eq(lessonStudioAssignments.learnerId, scope.learnerId)))
    .limit(1)) as StudioAssignmentRow[];
  if (!assignment || assignment.status !== "active") return null;
  const occurrenceId = studio.stepOccurrences[studio.cursor.stepIndex];
  if (!occurrenceId) return null;
  const ledger = ledgerOf(studio.steps, occurrenceId);

  // The assignment binds the learner's work to one session and generation.
  // A replaced session may still describe its prior save, never claim it is current.
  let contentChanged = assignment.lessonSessionId !== row.id || assignment.authorizedGenerationId !== studio.generationId;
  if (!contentChanged) {
    const [generation] = await db.select({ record: lessonStudioGenerations.record })
      .from(lessonStudioGenerations)
      .where(and(
        eq(lessonStudioGenerations.tenantId, scope.tenantId),
        eq(lessonStudioGenerations.learnerId, scope.learnerId),
        eq(lessonStudioGenerations.assignmentRowId, assignment.id),
        eq(lessonStudioGenerations.generationId, studio.generationId),
      ))
      .limit(1);
    const scopePins = generation ? (JSON.parse((generation.record as { scope: string }).scope) as string[]) : null;
    const resolved = scopePins ? await resolveStudioPlan(db, assignment).catch(() => null) : null;
    contentChanged = !scopePins || !resolved || !resolved.ok || resolved.plan.request.profileRevision !== scopePins[4];
  }
  const parsed = TodayResumeSourceSessionSchema.safeParse({
    sessionId: row.id,
    tutorId: assignment.tutorSlug,
    taskOccurrenceId: row.taskOccurrenceId ?? assignment.taskOccurrenceId ?? null,
    assignmentId: assignment.assignmentId,
    assignmentVersion: assignment.approvalVersion,
    resume: {
      contractVersion: TODAY_RESUME_CONTRACT_VERSION,
      sessionId: row.id,
      stepId: occurrenceId,
      workRevision: ledger.revision,
      artifactSummary: null,
      artifactParts: [],
      helpUsed: ledger.hintUsed || Boolean(ledger.checked?.hintUsed),
      savedAt: ledger.savedAt ?? studio.updatedAt ?? (row.startedAt ?? now).toISOString(),
      confirmed: true,
      contentChanged,
    },
  });
  return parsed.success ? parsed.data : null;
}
