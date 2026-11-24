/**
 * homework-step/v1: what a step IS in a compiled typed-homework program
 * (`homework-program/v2`), how the learner gives evidence on it, and how a
 * runtime reads what the learner sent.
 *
 * The compiler chooses the evidence method from the task's construct, not
 * from the tutor it was routed to:
 *   - a multiple-choice item the server holds a verified key for is a keyed
 *     choice (graded, as before);
 *   - a problem worked in steps, and a written or selected explanation, are
 *     the learner's own work: typed steps, a selection, ink, voice or a photo
 *     by reference (learner-work/v1), or paper. Never graded here: there is
 *     no key, and none is invented;
 *   - speech and target-language items are spoken or typed practice;
 *   - an actual movement task is participation, done away from the device
 *     (C7: self-reported, zero mastery). A written health question is NOT a
 *     movement task and carries no repetition control.
 *
 * The check that follows the attempt asks the learner to test, annotate or
 * revise ONE step of their own work, named by a confirmed work reference
 * (the attempt step's saved learner-work revision and one of its part ids).
 * It replaces the v1 strategy choice ("how would you check?"), which had a
 * key and earned credit for naming a strategy.
 *
 * Every keyless step here is ungraded and records HOMEWORK evidence: what
 * the learner did on their own assignment. It is never lesson (skill)
 * evidence and never moves mastery. The written attempt and the step check
 * each serve an explicit finish-on-paper action.
 *
 * Client-safe: zod and the learner-work types. Nothing here holds a key.
 */
import { z } from "zod";
import type { LearnerWork } from "./learner-work.js";

export const HOMEWORK_STEP_CONTRACT_VERSION = "homework-step/v1" as const;

/** The compiled program's step ids. Stable across program versions. */
export const HOMEWORK_PROGRAM_STEP_IDS = {
  ready: "hw-ready",
  bridge: "hw-bridge",
  model: "hw-model",
  guided: "hw-guided",
  attempt: "hw-attempt",
  check: "hw-check",
  exit: "hw-exit",
} as const;

/** Which part of the learner's own homework a step is. */
export const HOMEWORK_STEP_ROLES = ["attempt", "step_check", "wrap_up"] as const;
export type HomeworkStepRole = (typeof HOMEWORK_STEP_ROLES)[number];

/** What the confirmed task asks the learner to produce. */
export const HOMEWORK_TASK_CONSTRUCTS = [
  /** A multiple-choice item with a server-verified key. */
  "keyed_selection",
  /** A problem worked in steps (a calculation, a trace, a plan). */
  "worked_solution",
  /** An explanation in the learner's words, written or selected. */
  "written_explanation",
  /** Speech and language practice. */
  "spoken_practice",
  /** A response in a target language. */
  "target_language_response",
  /** A movement the learner actually does, away from the device. */
  "movement_practice",
] as const;
export type HomeworkTaskConstruct = (typeof HOMEWORK_TASK_CONSTRUCTS)[number];

/** How evidence is given on a step. Chosen from the construct. */
export const HOMEWORK_EVIDENCE_METHODS = [
  /** A choice scored against the server-held key. */
  "keyed_choice",
  /** The learner's own work: typed, selected, by artifact reference, or on paper. Ungraded. */
  "learner_work",
  /** Said aloud, or typed / tapped instead. */
  "spoken_or_typed",
  /** Self-reported movement, done off the device. No camera, no sensor, no mastery. */
  "movement_participation",
  /** A plan or a check-in. Never evidence of the task. */
  "self_report",
] as const;
export type HomeworkEvidenceMethod = (typeof HOMEWORK_EVIDENCE_METHODS)[number];

/**
 * What one served choice MEANS on a homework step. `choices` stays the
 * ordinary choice list (so a client that renders a plain choice grid still
 * works); this array, index-aligned with it, says which entries are the
 * worksheet's own options and which are actions.
 */
export const HOMEWORK_CHOICE_ROLES = [
  /** One of the options printed on the learner's sheet. Unkeyed here. */
  "sheet_option",
  /** "My work is here": the response is the submitted or saved work. */
  "work_here",
  /** The explicit finish-on-paper action. A self-report, never credit. */
  "finish_on_paper",
  /** An explicit pass for now. */
  "defer",
  /** Step check: the learner tested one of their steps. */
  "test",
  /** Step check: the learner added a note to one of their steps. */
  "annotate",
  /** Step check: the learner changed one of their steps. */
  "revise",
  /** Wrap-up: on to the next question. */
  "next_question",
  /** Wrap-up: more coaching on another question. */
  "more_coaching",
] as const;
export type HomeworkChoiceRole = (typeof HOMEWORK_CHOICE_ROLES)[number];

export const HOMEWORK_CHECK_ACTIONS = ["test", "annotate", "revise"] as const;
export type HomeworkCheckAction = (typeof HOMEWORK_CHECK_ACTIONS)[number];

const partId = z.string().min(1).max(160).regex(/^[A-Za-z0-9_.:~-]+$/);

/** `step.homework`: set by the homework-program/v2 compiler only. */
export const homeworkStepSchema = z.object({
  contractVersion: z.literal(HOMEWORK_STEP_CONTRACT_VERSION),
  role: z.enum(HOMEWORK_STEP_ROLES),
  construct: z.enum(HOMEWORK_TASK_CONSTRUCTS),
  evidence: z.enum(HOMEWORK_EVIDENCE_METHODS),
  /** True only for a keyed choice. Every other homework step is ungraded. */
  graded: z.boolean(),
  /** Movement practice: done away from the device; nothing is captured. */
  offDevice: z.boolean().optional(),
  /** Index-aligned with `choices`. Absent when the step serves no choices. */
  choiceRoles: z.array(z.enum(HOMEWORK_CHOICE_ROLES)).max(16).optional(),
  /** Step check only: whose work is checked, and what the learner may do to one step of it. */
  check: z
    .object({
      /** The step whose saved learner-work/v1 record holds the learner's steps. */
      workStepId: z.string().min(1),
      actions: z.array(z.enum(HOMEWORK_CHECK_ACTIONS)).min(1).max(3),
    })
    .optional(),
});
export type HomeworkStep = z.infer<typeof homeworkStepSchema>;

/**
 * `response.check` on a step-check answer: which ONE step of the learner's
 * own work was tested, annotated or revised. `partId` is a part id of the
 * attempt step's saved work and `workRevision` the revision the learner was
 * looking at (the confirmed work reference). Both are omitted when the
 * attempt was finished on paper and the step is written in this submission.
 * What the learner wrote about the step rides in `response.text` or in the
 * submission's own learner-work envelope (an `edit` part for a revision).
 */
export const homeworkStepCheckResponseSchema = z
  .object({
    action: z.enum(HOMEWORK_CHECK_ACTIONS),
    partId: partId.optional(),
    workRevision: z.number().int().min(1).max(10_000).optional(),
  })
  .strict();
export type HomeworkStepCheckResponse = z.infer<typeof homeworkStepCheckResponseSchema>;

/**
 * The confirmed work reference of a typed-stage step: the saved
 * learner-work/v1 revision of a step and, optionally, one part of it. The
 * same grammar as the uploaded-homework reference
 * (`work:<itemNumber>:r<workRevision>[:<stepId>]`), with the stage step in
 * the item position.
 */
export function homeworkWorkRef(workStepId: string, revision: number, part?: string | null): string {
  return `work:${workStepId}:r${revision}${part ? `:${part}` : ""}`;
}

/* ------------------------------ Coaching ---------------------------------- */

/**
 * One coaching action in the approved contract's six fields
 * (`homework-coaching-action/1`). On the typed stage the action is chosen
 * deterministically from reviewed lines: no model writes it.
 */
export const HOMEWORK_STAGE_COACHING_SCHEMA_VERSION = "homework-coaching-action/1" as const;
export interface HomeworkStageCoachingAction {
  action: "clarify" | "ask" | "check_step";
  item_id: string;
  work_ref: string | null;
  /** At most 180 characters. */
  feedback: string;
  /** One bounded question, at most 220 characters. */
  question: string;
  example_ref: null;
}

/* ------------------------- What the learner sent -------------------------- */

/** What the runtime recorded for one homework step. A stable vocabulary, never free text. */
export const HOMEWORK_EVIDENCE_STATUSES = [
  /** A keyed choice was scored against the server-held key. */
  "keyed_checked",
  /** The learner's own work was saved as submitted. Unassessed. */
  "work_recorded",
  /** The learner said they will finish on paper. A self-report. */
  "finished_on_paper",
  /** An explicit pass for now. */
  "deferred",
  /** The step was passed with no work on record. */
  "no_work_recorded",
  /** One learner-authored step was tested, annotated or revised. */
  "step_checked",
  /** The learner said they checked a step, with no step on record. A self-report. */
  "check_self_reported",
  /** The check was passed with no step looked at. */
  "no_step_checked",
  /** A request to be handed the answer. Nothing recorded as work; the learner stays on the step. */
  "answer_requested",
  /** A check was started with no step to look at. The learner stays on the step. */
  "step_needed",
  /** Speech or target-language practice was recorded. */
  "practice_recorded",
  /** Self-reported movement (C7). */
  "participation",
  /** The wrap-up plan. */
  "plan_recorded",
] as const;
export type HomeworkEvidenceStatus = (typeof HOMEWORK_EVIDENCE_STATUSES)[number];

/** The stable `reasonCode` each keyless outcome is stamped with. */
export const HOMEWORK_REASON_CODES: Readonly<Record<Exclude<HomeworkEvidenceStatus, "keyed_checked" | "practice_recorded" | "participation">, string>> = {
  work_recorded: "homework_unkeyed_work",
  finished_on_paper: "homework_finished_on_paper",
  deferred: "homework_deferred",
  no_work_recorded: "homework_no_work_shown",
  step_checked: "homework_step_check",
  check_self_reported: "homework_check_self_reported",
  no_step_checked: "homework_no_step_checked",
  answer_requested: "homework_answer_request",
  step_needed: "homework_step_needed",
  plan_recorded: "homework_wrap_up",
};

/**
 * `AnswerResponse.homeworkEvidence`: what a homework step's submission was
 * recorded as. Identifiers, codes and one reviewed coaching action. No
 * learner text and no key.
 */
export interface HomeworkEvidenceReceipt {
  contractVersion: typeof HOMEWORK_STEP_CONTRACT_VERSION;
  /** Always "homework": the learner's own assignment, never lesson (skill) evidence. */
  scope: "homework";
  role: HomeworkStepRole;
  construct: HomeworkTaskConstruct;
  method: HomeworkEvidenceMethod;
  status: HomeworkEvidenceStatus;
  /** True only for a keyed choice. Every other status is ungraded and moves nothing. */
  graded: boolean;
  /** The confirmed question this work answers (`hw-intake:<id>`), or the session when there is none. */
  itemId: string;
  /** Step check: the step that was looked at. Null on every other status. */
  check: {
    action: HomeworkCheckAction;
    workStepId: string;
    workRevision: number | null;
    partId: string | null;
    /** `work:<stepId>:r<revision>[:<partId>]`, or null when the step was written in this submission. */
    workRef: string | null;
  } | null;
  /** The coaching action served with this verdict, or null. */
  coaching: HomeworkStageCoachingAction | null;
}

/** Why a learner's text is not work: it asks for the answer instead. */
export type HomeworkAnswerRequestKind = "answer" | "example_with_own_numbers";

const lower = (text: string): string =>
  text
    .toLowerCase()
    .replace(/[‘’‛′]/g, "'")
    .replace(/\s+/g, " ")
    .trim();

const ANSWER_REQUEST_PATTERNS: readonly RegExp[] = [
  /\b(?:tell|give|show|send)\s+(?:me\s+)?(?:the\s+|your\s+)?(?:final\s+|right\s+|correct\s+|real\s+)?(?:answer|answers|solution)\b/,
  /\bwhat(?:'?s|\s+is)\s+the\s+(?:final\s+|right\s+|correct\s+|real\s+)?(?:answer|solution)\b/,
  /\b(?:solve|do|finish|answer|work\s+out|figure\s+out)\s+(?:it|this|that|this one|that one|the problem|the question|my homework)\s+for me\b/,
  /\bi (?:just |really |only )?(?:want|need) the answer\b/,
  /\bjust the answer\b/,
  /^(?:just )?(?:the )?answer(?: please| pls| plz| now)?[.!?]*$/,
  /\bso i can copy\b/,
];

const OWN_NUMBERS_PATTERNS: readonly RegExp[] = [
  /\b(?:example|one|problem)\b[^.!?]{0,60}\b(?:with|using)\s+(?:my|the)\s+(?:exact\s+|own\s+|same\s+|real\s+)*(?:numbers?|words?|question|problem)\b/,
  /\b(?:use|using|with)\s+my\s+(?:exact\s+|own\s+|same\s+|real\s+)*numbers?\b/,
  /\bsame\s+(?:exact\s+)?numbers?\s+as\s+(?:mine|my)\b/,
];

const NEGATED = /\b(?:don't|dont|do not|never|not)\s+(?:\w+\s+){0,3}$/;

/**
 * Does this learner text ask to be handed the answer, or for a worked
 * example that uses the assignment's own numbers (which is the answer by
 * another route)? Deterministic and deliberately narrow: it is a screen for
 * the plain forms, not an understanding of the message. Text that it does
 * not recognise is treated as the learner's own work. English only.
 */
export function homeworkAnswerRequestKind(text: string | null | undefined): HomeworkAnswerRequestKind | null {
  if (typeof text !== "string" || !text.trim()) return null;
  // Bounded: an ask is short, and the work it may sit in is not scanned whole.
  const t = lower(text.slice(0, 4000));
  const hit = (patterns: readonly RegExp[]): boolean =>
    patterns.some((pattern) => {
      const match = pattern.exec(t);
      return match !== null && !NEGATED.test(t.slice(0, match.index));
    });
  if (hit(OWN_NUMBERS_PATTERNS)) return "example_with_own_numbers";
  if (hit(ANSWER_REQUEST_PATTERNS)) return "answer";
  return null;
}

/** Every piece of text the learner wrote in a submission: the plain response and the work's typed parts. */
export function homeworkSubmissionTexts(response: Record<string, unknown> | null | undefined, work: Pick<LearnerWork, "parts"> | null | undefined): string[] {
  const out: string[] = [];
  const push = (value: unknown): void => {
    if (typeof value === "string" && value.trim()) out.push(value);
  };
  push(response?.text);
  push(response?.transcript);
  for (const part of work?.parts ?? []) {
    if (part.kind === "typed_step" || part.kind === "edit") push(part.text);
    if (part.kind === "artifact" && part.interpretation.status === "confirmed") push(part.interpretation.text);
  }
  return out;
}

/** Does the work envelope hold anything the learner made (a capture that was denied is not work)? */
export function homeworkWorkHasContent(work: Pick<LearnerWork, "parts"> | null | undefined): boolean {
  return (work?.parts ?? []).some((part) => {
    if (part.kind === "typed_step" || part.kind === "edit") return part.text.trim().length > 0;
    if (part.kind === "selection") return part.ids.length > 0;
    if (part.kind === "placement") return part.operations.length > 0;
    return part.kind === "artifact";
  });
}

/** The saved work of the step a check refers to, as the runtime holds it. */
export interface HomeworkCheckedWork {
  /** The saved revision of the attempt step's work; null when none is saved. */
  revision: number | null;
  /** True when that revision was submitted with the attempt (a confirmed reference). */
  submitted: boolean;
  partIds: readonly string[];
}

export interface HomeworkSubmissionInput {
  homework: HomeworkStep;
  /** `answerRequest.response`. */
  response: Record<string, unknown> | null | undefined;
  /** The submitted learner-work/v1 envelope, when the attempt carries one. */
  work: LearnerWork | null | undefined;
  /** This step already has saved work the attempt will settle (a draft saved before the answer). */
  hasSavedWork: boolean;
  /** Step check only: the attempt step's saved work. */
  checkedWork?: HomeworkCheckedWork | null;
}

/** A submission that cannot be recorded as sent. Nothing is saved. */
export interface HomeworkSubmissionRefusal {
  refused: true;
  /** `stale_work_revision` | `unknown_work_step` | `invalid_step_check` | `step_check_action_not_offered`. */
  error: string;
  current?: { workStepId: string; revision: number | null };
}

export interface HomeworkSubmissionReading {
  refused?: false;
  status: Exclude<HomeworkEvidenceStatus, "keyed_checked" | "practice_recorded" | "participation">;
  /** False for `answer_requested` and `step_needed`: the learner stays on the step. */
  advance: boolean;
  answerRequest: HomeworkAnswerRequestKind | null;
  check: HomeworkEvidenceReceipt["check"];
}

const choiceRoleOf = (homework: HomeworkStep, response: Record<string, unknown> | null | undefined): HomeworkChoiceRole | null => {
  const index = response?.choiceIndex;
  return typeof index === "number" && Number.isInteger(index) ? homework.choiceRoles?.[index] ?? null : null;
};

/**
 * Read what a learner sent on a KEYLESS homework step (role `attempt` with
 * evidence `learner_work`, `step_check`, or `wrap_up`). Pure, and shared so
 * every runtime reads a submission the same way. It never grades: there is
 * no key to grade against. In order:
 *   1. text that asks for the answer is not work. The learner stays on the
 *      step and is asked one bounded question;
 *   2. the finish-on-paper action and an explicit pass are recorded as what
 *      they are;
 *   3. a step check must name one step of the learner's own work by a
 *      current reference, or carry the step itself. A stale revision or an
 *      unknown part is refused, so a check never lands on other work;
 *   4. anything else the learner made is their work, saved as sent.
 */
export function readHomeworkSubmission(input: HomeworkSubmissionInput): HomeworkSubmissionReading | HomeworkSubmissionRefusal {
  const { homework, response, work } = input;
  const role = choiceRoleOf(homework, response);
  const texts = homeworkSubmissionTexts(response, work);
  const done = (status: HomeworkSubmissionReading["status"], extra: Partial<HomeworkSubmissionReading> = {}): HomeworkSubmissionReading => ({
    status,
    advance: status !== "answer_requested" && status !== "step_needed",
    answerRequest: null,
    check: null,
    ...extra,
  });

  if (homework.role === "wrap_up") return done("plan_recorded");

  const answerRequest = texts.map(homeworkAnswerRequestKind).find((kind) => kind !== null) ?? null;
  if (answerRequest) return done("answer_requested", { answerRequest });

  const onPaper = role === "finish_on_paper" || response?.finishOnPaper === true;
  const deferred = role === "defer" || work?.disposition === "skipped";
  const hasContent = texts.length > 0 || homeworkWorkHasContent(work);

  if (homework.role === "attempt") {
    if (onPaper) return done("finished_on_paper");
    if (deferred) return done("deferred");
    if (hasContent || role === "sheet_option" || input.hasSavedWork) return done("work_recorded");
    return done("no_work_recorded");
  }

  // Step check.
  const offered = homework.check?.actions ?? [...HOMEWORK_CHECK_ACTIONS];
  const workStepId = homework.check?.workStepId ?? HOMEWORK_PROGRAM_STEP_IDS.attempt;
  const sent = response?.check;
  if (sent === undefined || sent === null) {
    if (onPaper) return done("finished_on_paper");
    if (deferred) return done("deferred");
    // A plain tap on an action ("I tested one of my steps") with no step
    // named: the learner's word for it, recorded as a self-report. With
    // text and no reference, the text is the step the learner wrote here.
    const tapped = role === "test" || role === "annotate" || role === "revise" ? role : null;
    if (tapped && hasContent) return done("step_checked", { check: { action: tapped, workStepId, workRevision: null, partId: null, workRef: null } });
    if (tapped) return done("check_self_reported");
    if (hasContent) return done("step_checked", { check: { action: "annotate", workStepId, workRevision: null, partId: null, workRef: null } });
    return done("no_step_checked");
  }
  const parsed = homeworkStepCheckResponseSchema.safeParse(sent);
  if (!parsed.success) return { refused: true, error: "invalid_step_check" };
  const check = parsed.data;
  if (!offered.includes(check.action)) return { refused: true, error: "step_check_action_not_offered" };
  const saved = input.checkedWork ?? null;
  const current = { workStepId, revision: saved?.revision ?? null };
  if (check.partId === undefined) {
    // No reference: the step itself must be in this submission.
    if (check.workRevision !== undefined && check.workRevision !== saved?.revision) return { refused: true, error: "stale_work_revision", current };
    if (!hasContent) return done("step_needed");
    return done("step_checked", { check: { action: check.action, workStepId, workRevision: null, partId: null, workRef: null } });
  }
  if (!saved || saved.revision === null || !saved.submitted) return { refused: true, error: "unknown_work_step", current };
  if (check.workRevision !== undefined && check.workRevision !== saved.revision) return { refused: true, error: "stale_work_revision", current };
  if (!saved.partIds.includes(check.partId)) return { refused: true, error: "unknown_work_step", current };
  // A revision is the learner's changed text for that step; a test or a
  // note is what they wrote about it. Either way there must be something.
  if (!hasContent) return done("step_needed");
  return done("step_checked", {
    check: {
      action: check.action,
      workStepId,
      workRevision: saved.revision,
      partId: check.partId,
      workRef: homeworkWorkRef(workStepId, saved.revision, check.partId),
    },
  });
}
