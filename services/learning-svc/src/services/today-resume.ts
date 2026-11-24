/**
 * today-resume/v1 source (learning-svc): what the Today composer is told
 * about one learner's saved work and confirmed rewards.
 *
 * Everything here is READ from rows this service already owns. Nothing is
 * generated, scored or written:
 *   - the resumable in-progress lesson sessions (`lesson_sessions`, the shell
 *     cursor in `session_data`), each with the step it is on;
 *   - the saved work on that step (learner-work/v1: the `TaskDraftRecord` in
 *     the session's task ledger and its receipt), by revision and time. The
 *     record is looked up BY STEP ID and read by its shape, so any step that
 *     saves through that store (a task-support workspace, an authored step,
 *     a generated studio task) is described the same way, whatever task
 *     schema it carries or lacks;
 *   - the question on that step, exactly as the stored (served) step words it;
 *   - whether instructional help was used on that step, from the hint
 *     ladder, the exposure ledger, the assistance ledger and the teaching
 *     ledger;
 *   - the recognition grant of each recently completed session, through
 *     `projectLearnerCompletion` (the confirmed completion projection) and
 *     nothing else.
 *
 * The description of saved work is STRUCTURAL: part kinds and counts. It is
 * built from the envelope's shape and never reads a part's text, an
 * interpretation, an artifact reference or a selected id's meaning, and it
 * uses no answer key. A step's own total is quoted only where the served
 * step states it to the learner (an ordering step's item count).
 */
import { and, desc, eq, gte, inArray } from "drizzle-orm";
import { homeworkAssignments, lessonSessions, teacherLessonAssignments } from "@aivo/db";
import {
  getTutorShell,
  isItemExposed,
  isResumable,
  teachingLedgerOf,
  type Lesson,
  type LearnerWorkReceipt,
  type LessonShellState,
  type Step,
  type TaskDraftRecord,
} from "@aivo/lesson-shell";
import {
  TODAY_RESUME_ARTIFACT_KINDS,
  TODAY_RESUME_CONTRACT_VERSION,
  TODAY_RESUME_SOURCE_VERSION,
  TodayResumeSchema,
  TodayResumeSourceRewardSchema,
  TodayResumeSourceSchema,
  TodayResumeSourceSessionSchema,
  type TodayResume,
  type TodayResumeArtifactKind,
  type TodayResumeArtifactPart,
  type TodayResumeSource,
} from "@aivo/tutor-surface-protocol";
import { learningRouteLog } from "../lib/route-log.js";
import { activeQuarantinesFor } from "./corrections/quarantine.js";
import { projectLearnerCompletion } from "./learner-completion-projection.js";
import { learnerWorkResumeReceipts } from "./learner-work.js";
import { servedContentVersion } from "./mastery-observation-contract.js";
import { taskLedgerOf } from "./task-support/runtime.js";
import { isWholeLearnerAnySchema } from "./whole-learner-approval.js";
import { isStudioSessionData, studioTodayResumeEntry } from "./lesson-studio-resume.js";

/** In-progress sessions read per learner (newest first). */
const MAX_OPEN_SESSIONS = 12;
/** Completed sessions whose grant is read, and how far back. */
const MAX_COMPLETED_SESSIONS = 12;
const REWARD_WINDOW_MS = 48 * 60 * 60 * 1000;

/** The stored shell fields this module reads (a subset of the session's `lessonShell`). */
interface ResumeShell {
  tutorSlug: string;
  mode: "lesson" | "homework";
  lesson: Lesson;
  state: LessonShellState;
  taskOccurrenceId?: string | null;
  todayBinding?: { taskOccurrenceId: string } | null;
  entry?: {
    entrySource: "teacher_assigned" | "homework_upload";
    assignmentId: string | null;
    assignmentVersion: number | null;
    taskOccurrenceId?: string | null;
  } | null;
}

function shellOfRow(row: { sessionData: unknown }): ResumeShell | null {
  const shell = (row.sessionData as { lessonShell?: ResumeShell } | null)?.lessonShell;
  return shell && shell.lesson && Array.isArray(shell.lesson.steps) && shell.state ? shell : null;
}

/* ------------------------------ Privacy gates ----------------------------- */

/** The Health & SEL tutors: their sessions describe no saved work on Today. */
const WHOLE_LEARNER_TUTORS: ReadonlySet<string> = new Set(["harmony", "vigor"]);

/**
 * A whole-learner task step. Its serving is gated per learner (approval,
 * scope, district policy) at every wire exit; Today does not re-run that
 * gate, so it shows neither the step's question nor its work.
 */
export function isWholeLearnerResumeStep(step: Pick<Step, "domainTask">): boolean {
  return isWholeLearnerAnySchema(step.domainTask?.schema);
}

/**
 * Steps whose saved work is never described: a whole-learner step, any step
 * of a whole-learner or unscored reflective tutor, and a private reflection
 * or check-in (the learner's own words or feelings).
 */
export function resumeSummaryWithheld(step: Pick<Step, "kind" | "stage" | "domainTask">, tutorSlug: string): boolean {
  if (isWholeLearnerResumeStep(step)) return true;
  if (WHOLE_LEARNER_TUTORS.has(tutorSlug) || getTutorShell(tutorSlug)?.scoringMode === "unscored_reflective") return true;
  return step.kind === "reflect" || step.kind === "checkin" || step.stage === "reflect";
}

/* --------------------------- Structural summary --------------------------- */

const PART_LABELS: Record<Exclude<TodayResumeArtifactKind, "workspace">, readonly [string, string]> = {
  typed_step: ["typed line", "typed lines"],
  edit: ["edit", "edits"],
  placement: ["item placed", "items placed"],
  selection: ["choice selected", "choices selected"],
  ink: ["written or drawn page", "written or drawn pages"],
  voice: ["voice recording", "voice recordings"],
  photo: ["photo", "photos"],
};
/** Saved workspace state that has no countable parts (a task workspace saved before learner-work/v1). */
const SUMMARY_IN_PROGRESS = "Saved work in progress on this step.";

function joinList(items: string[]): string {
  if (items.length <= 1) return items.join("");
  return `${items.slice(0, -1).join(", ")} and ${items[items.length - 1]}`;
}

/** Objects left in place by one placement part (place / order / set-value, less removals). */
function placedObjectCount(operations: ReadonlyArray<{ kind: string; objectId?: string; objectIds?: string[] }>): number {
  const placed = new Set<string>();
  for (const op of operations) {
    if (op.kind === "remove" && op.objectId) placed.delete(op.objectId);
    else if (op.kind === "order") for (const id of op.objectIds ?? []) placed.add(id);
    else if (op.objectId) placed.add(op.objectId);
  }
  return placed.size;
}

/**
 * Kinds and counts of a saved record, and the sentence that says the same.
 * Reads the envelope's shape only. A record that holds nothing to count (a
 * denied capture and no work) has no parts and no sentence.
 */
export function savedWorkShape(step: Pick<Step, "kind" | "items">, record: Pick<TaskDraftRecord, "work" | "draft">): { parts: TodayResumeArtifactPart[]; summary: string | null } {
  const counts = new Map<TodayResumeArtifactKind, number>();
  const add = (kind: TodayResumeArtifactKind, n: number) => {
    if (n > 0) counts.set(kind, (counts.get(kind) ?? 0) + n);
  };
  for (const part of record.work?.parts ?? []) {
    if (part.kind === "typed_step") add("typed_step", 1);
    else if (part.kind === "edit") add("edit", 1);
    else if (part.kind === "placement") add("placement", placedObjectCount(part.operations));
    else if (part.kind === "selection") add("selection", part.ids.length);
    else if (part.kind === "artifact") add(part.ref.kind, 1);
    // `capture_denied` is not work: there is nothing saved to describe.
  }
  if (counts.size === 0 && Object.keys(record.draft ?? {}).length > 0) add("workspace", 1);

  // An ordering step shows every item it asks the learner to place.
  const orderTotal = step.kind === "order" && Array.isArray(step.items) && step.items.length > 0 ? step.items.length : null;
  const parts: TodayResumeArtifactPart[] = TODAY_RESUME_ARTIFACT_KINDS.flatMap((kind) => {
    const count = counts.get(kind);
    if (!count) return [];
    const capped = Math.min(count, 1024);
    return [kind === "placement" && orderTotal !== null && capped <= orderTotal ? { kind, count: capped, of: orderTotal } : { kind, count: capped }];
  });

  const phrases = parts.flatMap((part) => {
    if (part.kind === "workspace") return [];
    if (part.of !== undefined) return [`${part.count} of ${part.of} items placed in order`];
    const [one, many] = PART_LABELS[part.kind];
    return [`${part.count} ${part.count === 1 ? one : many}`];
  });
  if (phrases.length > 0) return { parts, summary: `Saved work: ${joinList(phrases)}.` };
  return { parts, summary: parts.length > 0 ? SUMMARY_IN_PROGRESS : null };
}

/* ------------------------------ Step facts ------------------------------- */

/** Steps that open or route a lesson and ask nothing. */
const NON_QUESTION_KINDS: ReadonlySet<string> = new Set(["welcome", "intake"]);
/** Purposes that make a presentation step a task the learner works on. */
const WORKING_PURPOSES: ReadonlySet<string> = new Set(["practice", "independent_check", "retention", "transfer"]);

/**
 * The question the stored (served) step asks, or null when it asks none.
 *
 * A `teach` step usually presents material, and its prompt is then a lead-in,
 * not a question. It is a task (a generated studio's "your turn", any step a
 * workspace is mounted on) when the step declares a working purpose or the
 * learner has work saved on it; then its prompt is what is outstanding. The
 * test is the step's own purpose and the saved record, never a task schema.
 */
export function outstandingQuestionOf(step: Pick<Step, "kind" | "prompt" | "purpose" | "domainTask">, hasSavedWork = false): string | null {
  if (NON_QUESTION_KINDS.has(step.kind) || isWholeLearnerResumeStep(step)) return null;
  if (step.kind === "teach" && !hasSavedWork && !WORKING_PURPOSES.has(step.purpose ?? "")) return null;
  const prompt = typeof step.prompt === "string" ? step.prompt.trim() : "";
  return prompt.length > 0 && prompt.length <= 2000 ? prompt : null;
}

/**
 * Was instructional help used on the step the session is on? Access
 * supports (an accommodation: read-aloud, a repeat, a reviewed
 * presentation) are not instructional help and do not count.
 */
export function stepHelpUsed(state: LessonShellState, step: Pick<Step, "id">): boolean {
  if (state.hintLevel > 0) return true;
  if (isItemExposed(state, step.id)) return true;
  if ((taskLedgerOf(state).assistance[step.id] ?? []).some((record) => record.kind !== "accommodation")) return true;
  const teaching = teachingLedgerOf(state).assistance[step.id];
  return Boolean(teaching && (teaching.maxGuidedHintIndex !== null || teaching.reteachViewed > 0 || teaching.speakModelRevealed));
}

const isoOrNull = (value: unknown): string | null => {
  if (typeof value !== "string") return null;
  const at = Date.parse(value);
  return Number.isFinite(at) ? new Date(at).toISOString() : null;
};

/**
 * The `resume` of one in-progress session, or null when it has no step to
 * return to. Pure: the caller supplies the receipt of the step's saved work
 * and whether the served content is withdrawn for correction.
 */
export function deriveTodayResume(input: {
  sessionId: string;
  tutorSlug: string;
  lesson: Pick<Lesson, "steps">;
  state: LessonShellState;
  /** The learner-work/v1 receipt of the current step's saved record, when it has one. */
  receipt: Pick<LearnerWorkReceipt, "status"> | null;
  contentWithdrawn: boolean;
  /** The session's start, for a state with no readable clock. */
  fallbackSavedAt: string;
}): TodayResume | null {
  const { state } = input;
  if (state.completedAt) return null;
  const step = input.lesson.steps[state.stepIndex];
  if (!step) return null;
  const record = taskLedgerOf(state).drafts[step.id];
  const shape = record && !resumeSummaryWithheld(step, input.tutorSlug) ? savedWorkShape(step, record) : null;
  const question = outstandingQuestionOf(step, record !== undefined);
  const savedAt = isoOrNull(record?.savedAt) ?? isoOrNull(state.pausedAt) ?? isoOrNull(state.clockAt) ?? input.fallbackSavedAt;
  const parsed = TodayResumeSchema.safeParse({
    contractVersion: TODAY_RESUME_CONTRACT_VERSION,
    sessionId: input.sessionId,
    stepId: step.id,
    workRevision: record?.revision ?? 0,
    artifactSummary: shape?.summary ?? null,
    artifactParts: shape?.parts ?? [],
    ...(question ? { outstandingQuestion: question } : {}),
    helpUsed: stepHelpUsed(state, step),
    savedAt,
    confirmed: true,
    contentChanged: input.contentWithdrawn || input.receipt?.status === "conflict",
  });
  return parsed.success ? parsed.data : null;
}

/* ------------------------------- The read -------------------------------- */

/**
 * Can a session started under an assignment still be entered through it?
 * Mirrors the prepare-time resolver (`resolveAssignmentEntry`): a withdrawn,
 * cancelled, removed or re-versioned assignment does not resume the session
 * that was started under it, so Today is not told about that session.
 */
async function assignmentStillOpen(
  db: any,
  scope: { tenantId: string; learnerId: string },
  entry: NonNullable<ResumeShell["entry"]>,
): Promise<boolean> {
  if (!entry.assignmentId) return true;
  if (entry.entrySource === "teacher_assigned") {
    const [assignment] = await db
      .select({ status: teacherLessonAssignments.status, version: teacherLessonAssignments.version, learnerIds: teacherLessonAssignments.learnerIds })
      .from(teacherLessonAssignments)
      .where(and(eq(teacherLessonAssignments.id, entry.assignmentId), eq(teacherLessonAssignments.tenantId, scope.tenantId)))
      .limit(1);
    if (!assignment || assignment.status !== "active") return false;
    const cohort = Array.isArray(assignment.learnerIds) ? (assignment.learnerIds as string[]) : [];
    if (!cohort.includes(scope.learnerId)) return false;
    return entry.assignmentVersion === null || entry.assignmentVersion === assignment.version;
  }
  const [homework] = await db
    .select({ learnerId: homeworkAssignments.learnerId, status: homeworkAssignments.status, currentVersion: homeworkAssignments.currentVersion })
    .from(homeworkAssignments)
    .where(eq(homeworkAssignments.id, entry.assignmentId))
    .limit(1);
  if (!homework || homework.learnerId !== scope.learnerId) return false;
  if (homework.status === "CANCELLED" || homework.status === "FAILED") return false;
  return entry.assignmentVersion === null || entry.assignmentVersion === Number(homework.currentVersion ?? 1);
}

/** The source entry of one in-progress session row, or null when it is not resumable. */
async function sessionEntry(
  db: any,
  scope: { tenantId: string; learnerId: string },
  row: { id: string; sessionData: unknown; startedAt: Date | null; taskOccurrenceId?: string | null },
  now: Date,
): Promise<TodayResumeSource["sessions"][number] | null> {
  const shell = shellOfRow(row);
  // LS-3: an aivo.lesson.v1 studio session has no lesson-shell state; its
  // stepId is the child occurrence of the step its journey cursor is on.
  if (!shell && isStudioSessionData(row.sessionData)) return studioTodayResumeEntry(db, scope, row, now);
  if (!shell || shell.mode !== "lesson" || !isResumable(shell.state, shell.lesson, now)) return null;
  if (shell.entry && !(await assignmentStillOpen(db, scope, shell.entry))) return null;
  const step = shell.lesson.steps[shell.state.stepIndex];
  if (!step) return null;
  const receipts = await learnerWorkResumeReceipts(db, {
    sessionId: row.id,
    tenantId: scope.tenantId,
    learnerId: scope.learnerId,
    lesson: shell.lesson,
    state: shell.state,
  });
  const withdrawn = (await activeQuarantinesFor(db, { contentVersion: servedContentVersion(shell.lesson.steps as unknown[]) })).length > 0;
  const resume = deriveTodayResume({
    sessionId: row.id,
    tutorSlug: shell.tutorSlug,
    lesson: shell.lesson,
    state: shell.state,
    receipt: receipts[step.id] ?? null,
    contentWithdrawn: withdrawn,
    fallbackSavedAt: (row.startedAt ?? now).toISOString(),
  });
  if (!resume) return null;
  const entry = TodayResumeSourceSessionSchema.safeParse({
    sessionId: row.id,
    tutorId: shell.tutorSlug,
    taskOccurrenceId: shell.todayBinding?.taskOccurrenceId ?? shell.taskOccurrenceId ?? shell.entry?.taskOccurrenceId ?? null,
    assignmentId: shell.entry?.assignmentId ?? null,
    assignmentVersion: shell.entry?.assignmentVersion ?? null,
    resume,
  });
  return entry.success ? entry.data : null;
}

/**
 * The today-resume-source/v1 of one learner. `scope` is the authorized
 * learner and tenant; every query is bound to both, so another learner's
 * session can never be read into it. Read-only.
 */
export async function readTodayResumeSource(
  db: any,
  scope: { tenantId: string; learnerId: string },
  now: Date,
): Promise<TodayResumeSource> {
  const open: Array<{ id: string; sessionData: unknown; startedAt: Date | null; taskOccurrenceId?: string | null }> = await db
    .select()
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.tenantId, scope.tenantId),
        eq(lessonSessions.learnerId, scope.learnerId),
        inArray(lessonSessions.status, ["CONTENT_READY", "IN_PROGRESS"]),
      ),
    )
    .orderBy(desc(lessonSessions.startedAt))
    .limit(MAX_OPEN_SESSIONS);

  const sessions: TodayResumeSource["sessions"][number][] = [];
  for (const row of open) {
    // One unreadable row (a shell stored in a shape this reader does not
    // know) is left out. It never fails the learner's whole Today read.
    try {
      const entry = await sessionEntry(db, scope, row, now);
      if (entry) sessions.push(entry);
    } catch (err) {
      learningRouteLog.logger.warn(
        { event: "today_resume.session_unreadable", sessionId: row.id, err },
        "an in-progress session could not be read for Today and was left out (ids only)",
      );
    }
  }

  const completed: Array<{ id: string; tenantId: string; learnerId: string; status: string; completedAt: Date | null; sessionData: unknown }> = await db
    .select()
    .from(lessonSessions)
    .where(
      and(
        eq(lessonSessions.tenantId, scope.tenantId),
        eq(lessonSessions.learnerId, scope.learnerId),
        eq(lessonSessions.status, "COMPLETED"),
        gte(lessonSessions.completedAt, new Date(now.getTime() - REWARD_WINDOW_MS)),
      ),
    )
    .orderBy(desc(lessonSessions.completedAt))
    .limit(MAX_COMPLETED_SESSIONS);

  const rewards: TodayResumeSource["rewards"][number][] = [];
  for (const row of completed) {
    // The confirmed completion projection is the only source of a reward.
    // No echo is passed: a grant is what the durable rows hold, or nothing.
    const projection = await projectLearnerCompletion(db, row).catch(() => null);
    if (!projection || typeof projection.grant === "string") continue;
    const reward = TodayResumeSourceRewardSchema.safeParse({
      sessionId: row.id,
      completionId: projection.receipt.completionId,
      grant: projection.grant,
    });
    if (reward.success) rewards.push(reward.data);
  }

  return TodayResumeSourceSchema.parse({
    version: TODAY_RESUME_SOURCE_VERSION,
    learnerId: scope.learnerId,
    asOf: now.toISOString(),
    sessions,
    rewards,
  });
}
