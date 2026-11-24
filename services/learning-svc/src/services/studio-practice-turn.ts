/**
 * C16 — what a step of a compiled studio practice lesson (studio-practice/v1)
 * records when it is answered.
 *
 * The compiler (@aivo/lesson-shell) says what each step is
 * (`step.practiceTurn`, studio-practice-turn/v1). This module is the
 * runtime's side, and it adds no route, no store and no response format:
 *
 *   - the learner's work arrives as a learner-work/v1 envelope on the answer
 *     attempt (or was saved through the draft route and is settled by it).
 *     `resolveWorkSubmission` has already bound, authorized and versioned it
 *     by the time this module reads it;
 *   - the shared reader (`readPracticeTurnSubmission`) says what was sent:
 *     the learner's own work, the unchanged starter, the explicit
 *     done-away-from-the-screen action, a pass, an adult's observation, or
 *     the plain acknowledgement of an older client;
 *   - who sent it is the runtime's own authentication of the request
 *     (`submittedBy`), never a field of the envelope. An observation is read
 *     only from an adult's submission; from a learner it is refused;
 *   - the verdict is stamped unscored with a practice reason and never
 *     counts toward mastery; the receipt is `unassessed`, `skipped` (a pass)
 *     or, for an adult's observation, `supported` with no credit. It is never
 *     `independent`, whatever the session row says about its evidence role;
 *   - the verdict hands the kept work back and carries exactly one cue.
 *
 * A step with no `practiceTurn` (every other lesson, and a practice lesson
 * stored before the contract) is not touched: `resolveStudioPracticeTurn`
 * returns null and the answer route behaves exactly as before.
 *
 * Nothing here logs learner text, a reference or a digest.
 */
import {
  practiceTurnObservedLevels,
  practiceTurnOwnParts,
  practiceTurnReceiptFacts,
  practiceTurnStamp,
  practiceTurnVerdict,
  readPracticeTurnSubmission,
  type LearnerWork,
  type LearnerWorkPartKind,
  type LessonShellState,
  type PracticeTurnReading,
  type PracticeTurnVerdict,
  type Step,
} from "@aivo/lesson-shell";
import type { AttemptWork, LearnerWorkRefusal, WorkCommit } from "./learner-work.js";
import { taskLedgerOf } from "./task-support/runtime.js";

export interface StudioPracticeTurnInput {
  step: Step;
  /** The learner-work/v1 envelope this attempt submits, when it carries one. */
  submitted: LearnerWork | null | undefined;
  /** The work `resolveWorkSubmission` resolved for this attempt (the submitted envelope, or the saved draft it settles). */
  commit: WorkCommit | null;
  /** Who the route authenticated: the learner's own token, or an adult's. */
  submittedBy: "learner" | "adult";
}

export type StudioPracticeTurnResolution =
  /** A submission that cannot be recorded as sent. Nothing is saved. */
  | { kind: "refused"; status: 403 | 409; body: Record<string, unknown> }
  | {
      kind: "recorded";
      reading: PracticeTurnReading;
      /** True when the learner stays on the step (the unchanged starter, an observation that saw nothing). */
      stay: boolean;
      /**
       * Fields laid over the verdict snapshot. `practiceTurn` is the stored
       * form: it names the kept work by revision and digest and does not
       * hold it. `feedback` is set on the independent try only, to the one
       * cue, so a client that reads only `feedback` shows that cue.
       */
      verdict: { feedback?: string; validity: "unscored"; reasonCode: string; countsTowardMastery: false; practiceTurn: PracticeTurnVerdict };
      /** The same block with the kept work in it, for the response. */
      returned: PracticeTurnVerdict;
      /** Facts laid over the receipt's verdict facts (`classifyLearnerWork`). */
      receiptFacts: ReturnType<typeof practiceTurnReceiptFacts>;
      /** Log fields: codes and counts only. */
      log: { role: string; status: string; form: string | null; observation: string | null; ownParts: number; partKinds: Partial<Record<LearnerWorkPartKind, number>> };
    };

/**
 * Resolve what answering a practice-wrapper step records. Null for a step
 * that is not one. Never throws.
 */
export function resolveStudioPracticeTurn(input: StudioPracticeTurnInput): StudioPracticeTurnResolution | null {
  const turn = input.step.practiceTurn;
  if (!turn) return null;
  const submitted = input.submitted ?? null;
  const saved = submitted ? null : input.commit?.record.work ?? null;
  const read = readPracticeTurnSubmission({ turn, submitted, saved, submittedBy: input.submittedBy });
  if (read.refused) {
    return { kind: "refused", status: read.status, body: { error: read.error, retryable: false, stepId: input.step.id } };
  }
  const keptWork = read.workKept ? input.commit?.record.work ?? null : null;
  const kept = keptWork && input.commit ? { revision: input.commit.attemptWork.revision, workDigest: input.commit.attemptWork.workDigest } : null;
  const stored = practiceTurnVerdict(read, kept);
  const returned = practiceTurnVerdict(read, kept && keptWork ? { ...kept, value: keptWork } : null);
  const own = turn.work ? practiceTurnOwnParts(submitted ?? saved, turn.work) : [];
  const partKinds: Partial<Record<LearnerWorkPartKind, number>> = {};
  for (const part of own) partKinds[part.kind] = (partKinds[part.kind] ?? 0) + 1;
  return {
    kind: "recorded",
    reading: read,
    stay: !read.advance,
    verdict: { ...(stored.feedbackCue ? { feedback: stored.feedbackCue.text } : {}), ...practiceTurnStamp(read), practiceTurn: stored },
    returned,
    receiptFacts: practiceTurnReceiptFacts(read),
    log: { role: read.role, status: read.status, form: read.form, observation: read.observation, ownParts: own.length, partKinds },
  };
}

/**
 * May this draft be saved on the step? An observation is an adult's record:
 * a learner's own token cannot save one, so a saved draft never holds an
 * observation an adult did not make. Null when the save may go ahead.
 */
export function studioPracticeDraftGate(step: Step, work: LearnerWork | null | undefined, savedBy: "learner" | "adult"): LearnerWorkRefusal | null {
  const turnWork = step.practiceTurn?.work;
  if (!turnWork || !work || savedBy === "adult") return null;
  // A selection on the observation surface, or an `observation` part (C17).
  const observes = practiceTurnObservedLevels(work, turnWork).length > 0;
  return observes ? { status: 403, body: { error: "practice_observation_requires_adult", retryable: false, stepId: step.id } } : null;
}

/**
 * The verdict block of a REPLAYED practice turn, with the kept work put back
 * in. The stored block names the work by revision and digest; the envelope
 * itself is read from the attempt row that submitted it, or, for an attempt
 * that settled a saved draft without sending an envelope, from the step's
 * saved record while that record is still the one this attempt settled.
 */
export function practiceTurnWithReturnedWork(
  stored: PracticeTurnVerdict,
  source: { attemptPayload: unknown; state: LessonShellState; stepId: string; attemptKey: string },
): PracticeTurnVerdict {
  if (!stored.returnedWork) return stored;
  const submitted = (source.attemptPayload as { work?: Pick<AttemptWork, "value"> } | null)?.work?.value ?? null;
  const record = taskLedgerOf(source.state).drafts[source.stepId];
  const settled = record?.submission;
  const saved = record?.work && settled && settled.attemptKey === source.attemptKey && settled.revision === record.revision ? record.work : null;
  const value = submitted ?? saved;
  return value ? { ...stored, returnedWork: { ...stored.returnedWork, value } } : stored;
}
