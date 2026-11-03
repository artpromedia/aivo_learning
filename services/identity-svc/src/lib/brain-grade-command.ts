/**
 * Enrolled-grade change → brain-svc owner command (CC-08 write authority).
 *
 * identity-svc owns the `learners` row; brain-svc owns `brain_states`.
 * Lessons read the BRAIN's `curriculum_alignment.grade_band` first
 * (learning-svc lesson-shell), so a grade change that only touched
 * `learners` never reached the next lesson. identity-svc must not write
 * brain_states itself (scripts/check-mastery-write-authority.mjs), so the
 * change travels the same way every other non-owner mutation does: a typed
 * `brain.enrolled_grade.set` command on the transactional outbox, enqueued
 * in the SAME transaction as the learners update, drained by identity-svc's
 * outbox worker to brain-svc's inbox (`/api/brain/inbox/commands`).
 *
 * The owner moves `grade_band` only (never the delivery level, mastery or
 * the scaffold ladder — a grade change is not an ability signal), lets the
 * latest observed change win, and records a no-op when the learner has no
 * brain yet (brain creation copies the learners row, already updated).
 */
import { randomUUID } from "node:crypto";
import { OWNER_COMMAND_TARGETS, enqueueOwnerCommand, type OutboxDbLike } from "@aivo/db";
import { normalizeGradeBand } from "@aivo/scoring";
import { IDENTITY_SOURCE } from "./staff-invite-operations.js";

export const ENROLLED_GRADE_COMMAND_TYPE = "brain.enrolled_grade.set" as const;

export interface EnrolledGradeCommandReceipt {
  enqueued: boolean;
  idempotencyKey: string | null;
  outboxId?: string;
  /** Why nothing was enqueued: the grade does not parse to a K..12 band. */
  refusedReason?: "grade_unresolvable";
}

/** Idempotency key for one grade change (one per change, not per learner). */
export function enrolledGradeCommandKey(learnerId: string, changeId: string): string {
  return `brain-cmd:enrolled-grade:${learnerId}:${changeId}`;
}

/**
 * Enqueue `brain.enrolled_grade.set` for a learner whose enrolled grade was
 * just written. Call with the SAME transaction handle as the learners
 * update so the command exists iff the change committed.
 */
export async function enqueueEnrolledGradeCommand(
  tx: OutboxDbLike,
  input: {
    tenantId: string;
    learnerId: string;
    gradeLevel: string;
    previousGradeLevel?: string | null;
    observedAt?: Date;
    changeId?: string;
  },
): Promise<EnrolledGradeCommandReceipt> {
  const gradeBand = normalizeGradeBand(input.gradeLevel);
  if (!gradeBand) return { enqueued: false, idempotencyKey: null, refusedReason: "grade_unresolvable" };
  const changeId = input.changeId ?? randomUUID();
  const idempotencyKey = enrolledGradeCommandKey(input.learnerId, changeId);
  const previousGradeBand = normalizeGradeBand(input.previousGradeLevel ?? null);
  const result = await enqueueOwnerCommand(tx, {
    target: OWNER_COMMAND_TARGETS.brainStateCommands,
    commandType: ENROLLED_GRADE_COMMAND_TYPE,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    sourceService: IDENTITY_SOURCE,
    sourceEventId: changeId,
    observedAt: input.observedAt ?? new Date(),
    payload: {
      gradeBand,
      gradeLevel: input.gradeLevel.slice(0, 32),
      ...(input.previousGradeLevel ? { previousGradeLevel: input.previousGradeLevel.slice(0, 32) } : {}),
      ...(previousGradeBand ? { previousGradeBand } : {}),
    },
    idempotencyKey,
  });
  return { enqueued: result.enqueued, outboxId: result.id, idempotencyKey };
}
