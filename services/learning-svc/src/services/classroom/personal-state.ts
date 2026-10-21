/**
 * A classroom participant's own state has THREE independent owners, so no
 * actor can clear another's:
 *   - the learner's break  (learner_break — only /me/break changes it)
 *   - the teacher's stop   (teacher_stopped — only stop/resume_learner)
 *   - the access hold      (derived: any open/acknowledged access_issue)
 * `personal_state` is the materialized result, precedence
 * access_hold > personal_break > stopped > working (the order
 * effectiveClassroomState reads). A teacher resume clears only the teacher's
 * stop; resolving one access issue releases the hold only when no other
 * access issue for that participant is still open.
 */
import { and, count, eq, inArray, sql } from "drizzle-orm";
import { classroomHelpRequests, classroomSessionParticipants } from "@aivo/db";
import type { ClassroomPersonalState } from "@aivo/aivo-intelligence-contracts";

export function derivePersonalState(f: { learnerBreak: boolean; teacherStopped: boolean; accessHoldOpen: boolean }): {
  state: ClassroomPersonalState;
  reason: string | null;
} {
  if (f.accessHoldOpen) return { state: "access_hold", reason: "access_issue_reported" };
  if (f.learnerBreak) return { state: "personal_break", reason: "learner_break" };
  if (f.teacherStopped) return { state: "stopped", reason: "teacher_stop" };
  return { state: "working", reason: null };
}

/** Re-derive under the participant row lock (call inside a transaction). */
export async function recomputePersonalState(
  tx: any,
  participantId: string,
  patch: { learnerBreak?: boolean; teacherStopped?: boolean; lastSeenAt?: Date } = {},
): Promise<any | null> {
  const [p] = await tx.select().from(classroomSessionParticipants).where(eq(classroomSessionParticipants.id, participantId)).for("update");
  if (!p) return null;
  const [{ open }] = await tx
    .select({ open: count() })
    .from(classroomHelpRequests)
    .where(
      and(
        eq(classroomHelpRequests.liveSessionId, p.liveSessionId),
        eq(classroomHelpRequests.learnerId, p.learnerId),
        eq(classroomHelpRequests.kind, "access_issue"),
        inArray(classroomHelpRequests.status, ["open", "acknowledged"]),
      ),
    );
  const learnerBreak = patch.learnerBreak ?? p.learnerBreak;
  const teacherStopped = patch.teacherStopped ?? p.teacherStopped;
  const { state, reason } = derivePersonalState({ learnerBreak, teacherStopped, accessHoldOpen: Number(open) > 0 });
  const [updated] = await tx
    .update(classroomSessionParticipants)
    .set({
      learnerBreak,
      teacherStopped,
      personalState: state,
      personalStateReason: reason,
      ...(patch.lastSeenAt ? { lastSeenAt: patch.lastSeenAt } : {}),
      updatedAt: new Date(),
      version: sql`${classroomSessionParticipants.version} + 1`,
    })
    .where(eq(classroomSessionParticipants.id, p.id))
    .returning();
  return updated;
}
