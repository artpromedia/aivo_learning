/**
 * C19 — what a step of a compiled typed-homework program (homework-program/v2)
 * records when it is answered, and the one coaching action served with it.
 *
 * The compiler (@aivo/lesson-shell) decides what each step is
 * (`step.homework`, homework-step/v1). This module is the runtime's side:
 *
 *   - it reads a keyless submission with the shared reader
 *     (`readHomeworkSubmission`): the learner's own work, the finish-on-paper
 *     action, a pass, a check of ONE learner-authored step by its confirmed
 *     work reference, or a request to be handed the answer;
 *   - it resolves the confirmed work reference from the SERVER's ledger: the
 *     attempt step's saved learner-work/v1 record, its revision, whether it
 *     was submitted, and its part ids. Nothing a client claims about that
 *     work is trusted; a stale revision or an unknown part is refused;
 *   - it stamps the verdict as homework evidence that is unscored and never
 *     counts toward mastery, with a stable reason code;
 *   - it builds the coaching action in the approved contract's six fields
 *     (homework-coaching-action/1). No model writes it: the lines below are
 *     fixed, hold nothing of the task, and each still passes the release
 *     decision (homework-release/1) against the task before it is served. A
 *     line that does not clear is replaced by the reviewed neutral cue.
 *
 * A request for the answer ("solve it for me", "show a different example
 * with my exact numbers") is never work and never an example on the
 * learner's numbers: the learner stays on the step and gets one bounded
 * question.
 *
 * A step with no `homework` (every authored lesson, and a program compiled
 * under v1) is not touched: `resolveHomeworkStep` returns null and the
 * answer route behaves exactly as before.
 *
 * Nothing here logs or returns learner text or a key.
 */
import { RELEASE_VERSION, releaseOrNeutralCue, type ReleaseItem } from "@aivo/answer-withholding/release";
import {
  HOMEWORK_REASON_CODES,
  HOMEWORK_STEP_CONTRACT_VERSION,
  readHomeworkSubmission,
  type HomeworkAnswerRequestKind,
  type HomeworkCheckedWork,
  type HomeworkEvidenceReceipt,
  type HomeworkEvidenceStatus,
  type HomeworkStageCoachingAction,
  type HomeworkStep,
  type LearnerWork,
  type LessonShellState,
  type Step,
} from "@aivo/lesson-shell";
import { taskLedgerOf } from "./task-support/runtime.js";
import { feedbackLanguageOf } from "./speech-response.js";

export { RELEASE_VERSION };

/** The confirmed task a typed-homework session was compiled from, as the session stores it. */
export interface HomeworkStageTask {
  taskText: string;
  choices?: readonly string[] | null;
  verifiedCorrectChoiceIndex?: number | null;
}

/** The fixed coaching lines of the typed stage. Each holds nothing of any task. */
export const HOMEWORK_STAGE_COACHING_LINES = {
  answer_on_attempt: {
    feedback: "I can't solve it for you. Your answer has to be yours.",
    question: "What is one first step you could try?",
  },
  example_on_attempt: {
    feedback: "I can't make an example with your numbers. That would give the answer away.",
    question: "Which step from the example we did could you try on yours?",
  },
  answer_on_check: {
    feedback: "I can't check it by solving it for you.",
    question: "Which one of your steps do you want to look at first?",
  },
  example_on_check: {
    feedback: "I can't make an example with your numbers. That would give the answer away.",
    question: "Which one of your steps do you want to look at first?",
  },
  step_needed: {
    feedback: "You picked a step.",
    question: "What did you find when you tested it, or what do you want to add or change?",
  },
  step_checked: {
    feedback: "You looked again at your own step.",
    question: "Is there another step you want to look at before you finish?",
  },
} as const satisfies Record<string, { feedback: string; question: string }>;

type CoachingLineKey = keyof typeof HOMEWORK_STAGE_COACHING_LINES;

/** D-22: the same coaching lines in Spanish, for a lesson taught in `es` / `es-*`. */
export const HOMEWORK_STAGE_COACHING_LINES_ES = {
  answer_on_attempt: {
    feedback: "No puedo resolverlo por ti. Tu respuesta tiene que ser tuya.",
    question: "¿Cuál es un primer paso que podrías intentar?",
  },
  example_on_attempt: {
    feedback: "No puedo hacer un ejemplo con tus números. Eso revelaría la respuesta.",
    question: "¿Qué paso del ejemplo que hicimos podrías intentar en el tuyo?",
  },
  answer_on_check: {
    feedback: "No puedo revisarlo resolviéndolo por ti.",
    question: "¿Cuál de tus pasos quieres revisar primero?",
  },
  example_on_check: {
    feedback: "No puedo hacer un ejemplo con tus números. Eso revelaría la respuesta.",
    question: "¿Cuál de tus pasos quieres revisar primero?",
  },
  step_needed: {
    feedback: "Elegiste un paso.",
    question: "¿Qué encontraste al probarlo, o qué quieres agregar o cambiar?",
  },
  step_checked: {
    feedback: "Volviste a mirar tu propio paso.",
    question: "¿Hay otro paso que quieras revisar antes de terminar?",
  },
} as const satisfies Record<CoachingLineKey, { feedback: string; question: string }>;

const stageItemId = (intakeId: string | null | undefined, sessionId: string): string =>
  intakeId ? `hw-intake:${intakeId}` : `hw-session:${sessionId}`;

function releaseItemOf(task: HomeworkStageTask | null, itemId: string): ReleaseItem {
  const choices = (task?.choices ?? []).map((c) => String(c)).filter((c) => c.trim());
  const index = task?.verifiedCorrectChoiceIndex;
  const expectedAnswer =
    typeof index === "number" && Number.isInteger(index) && index >= 0 && index < choices.length ? String.fromCharCode(65 + index) : null;
  return { itemId: `typed:${itemId}`, problemText: task?.taskText ?? null, expectedAnswer, choices: choices.length > 0 ? choices : null };
}

/**
 * One coaching action from a fixed line, cleared by the release decision
 * against the task. The feedback and the question are judged as the one
 * text the learner is served. When that text does not clear, the reviewed
 * neutral cue is the question and there is no feedback.
 */
function coachingAction(
  kind: HomeworkStageCoachingAction["action"],
  line: CoachingLineKey,
  input: { itemId: string; workRef: string | null; task: HomeworkStageTask | null; locale?: string | null },
): { action: HomeworkStageCoachingAction; served: "candidate" | "neutral_cue" } {
  const { feedback, question } = (feedbackLanguageOf(input.locale) === "es" ? HOMEWORK_STAGE_COACHING_LINES_ES : HOMEWORK_STAGE_COACHING_LINES)[line];
  const released = releaseOrNeutralCue(`${feedback} ${question}`, {
    item: releaseItemOf(input.task, input.itemId),
    displayed: [],
    learnerText: null,
    rung: "reread",
  });
  const cleared = released.served === "candidate";
  return {
    served: released.served,
    action: {
      action: kind,
      item_id: input.itemId,
      work_ref: input.workRef,
      feedback: cleared ? feedback : "",
      question: cleared ? question : released.text.slice(0, 220),
      example_ref: null,
    },
  };
}

/** The text a client that reads only `feedback` shows for a coaching action. */
export function coachingProjection(action: HomeworkStageCoachingAction): string {
  return [action.feedback, action.question].filter((part) => part.trim()).join(" ");
}

/** The attempt step's saved work as the server holds it: the confirmed reference a check may name. */
function checkedWorkOf(state: LessonShellState, workStepId: string): HomeworkCheckedWork | null {
  const record = taskLedgerOf(state).drafts[workStepId];
  if (!record?.work) return null;
  return {
    revision: record.revision,
    submitted: record.submission !== undefined && record.submission.revision === record.revision,
    partIds: record.work.parts.map((part) => part.id),
  };
}

export interface HomeworkStepInput {
  step: Step;
  state: LessonShellState;
  sessionId: string;
  /** The confirmed typed intake (`hw-intake:<id>` is the question id), when the session has one. */
  intakeId: string | null;
  task: HomeworkStageTask | null;
  response: Record<string, unknown> | null | undefined;
  /** The learner-work/v1 envelope this attempt submits, when it carries one. */
  work: LearnerWork | null | undefined;
  /** D-22: the lesson's instruction locale; coaching lines follow it (English otherwise). */
  locale?: string | null;
}

export type HomeworkStepResolution =
  /** A submission that cannot be recorded as sent. Nothing is saved. */
  | { kind: "refused"; status: 409; body: Record<string, unknown> }
  | {
      kind: "recorded";
      evidence: HomeworkEvidenceReceipt;
      /**
       * The verdict's validity for a keyless step. Null for a keyed choice,
       * speech and movement, which keep the validity their own paths give.
       */
      stamp: { validity: "unscored"; reasonCode: string; countsTowardMastery: false } | null;
      /** True when the learner stays on the step (an answer request, a check with no step). */
      stay: boolean;
      /** Stay turns: the text served as `feedback` (the coaching action's projection). */
      feedback: string | null;
      /** Log fields: codes only. */
      log: { role: HomeworkStep["role"]; status: HomeworkEvidenceStatus; action: string | null; answerRequest: HomeworkAnswerRequestKind | null; coaching: string | null; release: string | null };
    };

/**
 * Resolve what answering a homework step records. Null for a step that is
 * not part of a v2 compiled program. Never throws.
 */
export function resolveHomeworkStep(input: HomeworkStepInput): HomeworkStepResolution | null {
  const homework = input.step.homework;
  if (!homework) return null;
  const itemId = stageItemId(input.intakeId, input.sessionId);
  const receipt = (status: HomeworkEvidenceStatus, extra: Partial<Pick<HomeworkEvidenceReceipt, "check" | "coaching">> = {}): HomeworkEvidenceReceipt => ({
    contractVersion: HOMEWORK_STEP_CONTRACT_VERSION,
    scope: "homework",
    role: homework.role,
    construct: homework.construct,
    method: homework.evidence,
    status,
    graded: homework.graded,
    itemId,
    check: null,
    coaching: null,
    ...extra,
  });
  const plain = (status: "keyed_checked" | "practice_recorded" | "participation"): HomeworkStepResolution => ({
    kind: "recorded",
    evidence: receipt(status),
    stamp: null,
    stay: false,
    feedback: null,
    log: { role: homework.role, status, action: null, answerRequest: null, coaching: null, release: null },
  });
  // The graded and the participation methods keep their own scoring paths.
  if (homework.role === "attempt") {
    if (homework.evidence === "keyed_choice") return plain("keyed_checked");
    if (homework.evidence === "spoken_or_typed") return plain("practice_recorded");
    if (homework.evidence === "movement_participation") return plain("participation");
  }

  const workStepId = homework.check?.workStepId ?? null;
  const read = readHomeworkSubmission({
    homework,
    response: input.response,
    work: input.work ?? null,
    hasSavedWork: Boolean(taskLedgerOf(input.state).drafts[input.step.id]?.work?.parts.length),
    checkedWork: workStepId ? checkedWorkOf(input.state, workStepId) : null,
  });
  if (read.refused) {
    return { kind: "refused", status: 409, body: { error: read.error, retryable: false, stepId: input.step.id, ...(read.current ? { current: read.current } : {}) } };
  }

  const onCheck = homework.role === "step_check";
  const line: CoachingLineKey | null =
    read.status === "answer_requested"
      ? read.answerRequest === "example_with_own_numbers"
        ? onCheck
          ? "example_on_check"
          : "example_on_attempt"
        : onCheck
          ? "answer_on_check"
          : "answer_on_attempt"
      : read.status === "step_needed"
        ? "step_needed"
        : read.status === "step_checked"
          ? "step_checked"
          : null;
  const coached = line
    ? coachingAction(read.status === "step_checked" ? "check_step" : "ask", line, { itemId, workRef: read.check?.workRef ?? null, task: input.task, locale: input.locale })
    : null;
  const stay = !read.advance;
  return {
    kind: "recorded",
    evidence: receipt(read.status, { check: read.check, coaching: coached?.action ?? null }),
    stamp: { validity: "unscored", reasonCode: HOMEWORK_REASON_CODES[read.status], countsTowardMastery: false },
    stay,
    feedback: stay && coached ? coachingProjection(coached.action) : null,
    log: {
      role: homework.role,
      status: read.status,
      action: read.check?.action ?? null,
      answerRequest: read.answerRequest,
      coaching: coached?.action.action ?? null,
      release: coached?.served ?? null,
    },
  };
}

/**
 * The session's entry provenance as a client may see it. The stored entry
 * keeps the confirmed homework item the program was compiled from, and for
 * an assignment-bound item that snapshot holds the server-verified choice
 * index (`homeworkItem.verifiedCorrectChoiceIndex`). That index is a key:
 * it stays in the stored session, where the compiler and the release
 * decision read it, and is left off every response. Everything else on the
 * entry (the learner's own confirmed question and its choices included) is
 * returned as stored.
 */
export function homeworkEntryForClient<T extends object>(entry: T | null | undefined): T | null {
  if (!entry) return null;
  const item = (entry as { homeworkItem?: unknown }).homeworkItem;
  if (!item || typeof item !== "object" || !("verifiedCorrectChoiceIndex" in item)) return entry;
  const { verifiedCorrectChoiceIndex: _key, ...shown } = item as Record<string, unknown>;
  return { ...entry, homeworkItem: shown };
}

/** The task a stored typed-homework session was compiled from (for the release decision only). */
export function homeworkStageTaskOf(shell: { entry?: unknown; lesson: { homeworkTie: string | null } }): HomeworkStageTask | null {
  const entry = (shell.entry ?? null) as { homeworkItem?: Partial<HomeworkStageTask> | null; objective?: Record<string, unknown> | null } | null;
  const item = entry?.homeworkItem ?? null;
  if (item && typeof item.taskText === "string" && item.taskText.trim()) {
    return {
      taskText: item.taskText,
      choices: Array.isArray(item.choices) ? item.choices : null,
      verifiedCorrectChoiceIndex: typeof item.verifiedCorrectChoiceIndex === "number" ? item.verifiedCorrectChoiceIndex : null,
    };
  }
  const objectiveText = entry?.objective?.objectiveText;
  if (typeof objectiveText === "string" && objectiveText.trim()) return { taskText: objectiveText };
  return shell.lesson.homeworkTie ? { taskText: shell.lesson.homeworkTie } : null;
}
