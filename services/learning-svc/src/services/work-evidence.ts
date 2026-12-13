/**
 * work-evidence/v1 runtime for the lesson shell (C17): the one adapter that
 * reads constructed work against what the step was served with.
 *
 * It sits inside the answer transaction, after the submitted work has been
 * resolved (`resolveWorkSubmission`) and before anything is scored, and it
 * decides for a step that carries a generated activity, a studio task or an
 * evidence form:
 *
 *   - `hold`: nothing could be read as a response yet (blank, an untouched
 *     starter, a part still empty, something that is not on the served
 *     task). The work is saved, the learner stays on the step, no attempt is
 *     counted and nothing is marked wrong. After `MAX_CLARIFICATION_HOLDS`
 *     holds the step closes unscored, so nobody is stuck on it;
 *   - `outcome`: the adapter's own verdict. A constructed-response form read
 *     by its registered definition (met, not yet, or outside the rubric and
 *     kept for review), an observation record, studio practice, work with a
 *     rubric only a person applies, or a scorer that was not available;
 *   - `score`: a keyed generated activity. The existing keyed scorer scores
 *     it exactly as before; the adapter then names the learner's own mark
 *     the missed criterion points to (`scoredWorkEvidence`);
 *   - null: not this adapter's step, or a plain response on an unscored
 *     activity. Nothing changes.
 *
 * Rules it keeps:
 *   - a scored claim rests only on an approved rubric and response pair: a
 *     registered keyed template read by the keyed scorer, or a registered
 *     constructed-response definition read by its scorer. Everything else is
 *     recorded with no verdict;
 *   - a scorer that is missing or throws never produces a miss: the work is
 *     kept (`scorer_unavailable`) and waits to be read;
 *   - the response method never changes credit, and no client claim can
 *     raise a status: the receipt is still classified by
 *     `classifyLearnerWork` from the server's own verdict and ledgers;
 *   - nothing here consults a model.
 *
 * Log lines carry codes and counts only. Free text (a composed field, a
 * sketch description, an observer's note, a form's sentences) is never
 * logged, never put on an event payload outside the work envelope, and
 * never copied into the scoring `response` the session state keeps.
 */
import { and, eq } from "drizzle-orm";
import { lessonShellEvents } from "@aivo/db";
import { releaseOrNeutralCue } from "@aivo/answer-withholding/release";
import {
  CONSTRUCTED_RESPONSE_SCORER_VERSION,
  ENCOURAGE,
  STUDIO_RESPONSE_CONTRACT,
  TRY_AGAIN,
  WORK_EVIDENCE_CONTRACT_VERSION,
  approvedActivityScorer,
  constructedResponseRegistry,
  correctChoiceIndexes,
  evidenceFormTag,
  hasEvidenceBinding,
  keyedMissTarget,
  learnerWorkEvidenceOutcome,
  learnerWorkHasEvidenceFormParts,
  learnerWorkToEvidenceFormResponse,
  learnerWorkToStudioResponse,
  scoreConstructedResponse,
  studioDispositionOf,
  studioObservationReading,
  studioResponseFacts,
  studioResponseShape,
  studioKeyedResponse,
  studioMissTarget,
  studioResponseToLearnerWork,
  studioSurfaceId,
  type ConstructedResponseDefinition,
  type ConstructedResponseRegistry,
  type ConstructedResponseScore,
  type LearnerWork,
  type LearnerWorkReceipt,
  type LearnerWorkResponseMode,
  type LessonShellState,
  type Step,
  type StudioResponse,
  type TaskDraftRecord,
  type WorkEvidenceBlock,
  type WorkEvidenceReceipt,
  type WorkEvidenceTarget,
} from "@aivo/lesson-shell";
import { servedStepDigest } from "./learner-work.js";
import { taskLedgerOf } from "./task-support/runtime.js";

/** Clarification holds a step takes before it closes unscored. */
export const MAX_CLARIFICATION_HOLDS = 2;

/* ------------------------------- Definitions ------------------------------ */

let registryOverride: ConstructedResponseRegistry | null = null;

/** Tests only: read evidence forms against this registry (null restores the registered definitions). */
export function setConstructedResponseRegistryForTests(registry: ConstructedResponseRegistry | null): void {
  registryOverride = registry;
}

function definitionFor(form: { formId: string; version: number }): ConstructedResponseDefinition | null {
  return (registryOverride ?? constructedResponseRegistry()).get(form.formId, form.version);
}

/** LS-3: the registry the evidence forms are read against (the test override when one is set), for the lesson studio's scorer. */
export function constructedDefinitionFor(form: { formId: string; version: number }): ConstructedResponseDefinition | null {
  return definitionFor(form);
}

/** The scorer of a step's evidence form when its definition is registered in this build, else null. */
export function evidenceFormScorer(step: Pick<Step, "evidenceForm">): string | null {
  return step.evidenceForm && definitionFor(step.evidenceForm) ? CONSTRUCTED_RESPONSE_SCORER_VERSION : null;
}

/* ---------------------------------- Copy ---------------------------------- */

/** What a clarification request says. One short line per reason; none of them states or hints at an answer. */
export const CLARIFICATION_LINES: Readonly<Record<string, string>> = {
  blank_response: "Nothing is here yet. Add your work, then send it again.",
  unchanged_starter: "This is still the starting version. Change it to show your thinking, then send it again.",
  incomplete_response: "One part is not finished yet. Finish it, then send it again.",
  one_choice_needed: "Choose one answer, then send it again.",
  response_not_on_served_task: "That does not match this task. Check your work, then send it again.",
  form_response_required: "This task needs your own work in the form. Fill it in, then send it.",
};
/** Work that is kept with no verdict (the line the unscored speaking fallback already uses). */
const SAVED_FOR_ANOTHER_CHECK = "Your response is saved. We can check the idea another way.";
const PRACTICE_SAVED = "Your practice is saved.";
const OBSERVATION_SAVED = "The observation is saved.";
const OBSERVATION_NOT_MADE = "Saved. No observation was recorded.";
const EMPTY_FIELD_CUE = "This part is still empty.";

/* --------------------------------- Studio --------------------------------- */

export interface StudioRefusal {
  status: 403 | 409;
  body: Record<string, unknown>;
}

/** What of a studio request the checks read (a draft and a submission share it). */
export interface StudioRequest {
  taskId: string;
  version: number;
  response: StudioResponse;
}

/**
 * Is this studio response for the task the step is served with now, and may
 * this caller send it? Refusals save nothing:
 *   - 409 `not_a_studio_step`: the step has no studio task and is not a
 *     studio practice try;
 *   - 409 `stale_studio_task`: another task id or version than the served
 *     one (the id ends in a hash of the task's content, so changed content
 *     is a different id). `current` names the served task;
 *   - 409 `studio_action_mismatch`: a body for another action;
 *   - 403 `adult_observer_required`: an observation from a learner caller.
 *     A learner never records their own observation level, the rule the
 *     kindergarten observation routes apply.
 */
export function studioRequestRefusal(step: Step, studio: StudioRequest, caller: { learner: boolean }): StudioRefusal | null {
  const served = servedStudioBinding(step);
  if (!served) return { status: 409, body: { error: "not_a_studio_step", retryable: false, stepId: step.id } };
  if (served.taskId !== studio.taskId || served.version !== studio.version) {
    return { status: 409, body: { error: "stale_studio_task", retryable: false, stepId: step.id, current: { taskId: served.taskId, version: served.version } } };
  }
  if (served.action !== null && served.action !== studio.response.action) {
    return { status: 409, body: { error: "studio_action_mismatch", retryable: false, stepId: step.id, expected: served.action } };
  }
  if (studio.response.action === "observe" && caller.learner) return { status: 403, body: { error: "adult_observer_required", retryable: false } };
  return null;
}

/** The version a studio response names on a studio practice try (studio-practice-turn/v1). */
export const PRACTICE_TRY_STUDIO_VERSION = 1;

/**
 * What a studio response on this step has to name. A generated studio task
 * is named by its own id and version and takes its one action. The
 * independent try of a studio practice lesson (C16) carries no studio task
 * (a practice step never carries another response contract): it is named by
 * its step id and version 1, and it takes any action, because the try takes
 * a draft, an explanation, a directed action or an adult's observation.
 * What is sent there is read by the practice turn's own reader and is
 * practice, whatever the action. Null: the step takes no studio response.
 */
function servedStudioBinding(step: Step): { taskId: string; version: number; action: StudioResponse["action"] | null } | null {
  if (step.studioTask) return { taskId: step.studioTask.taskId, version: step.studioTask.version, action: step.studioTask.action };
  if (step.practiceTurn?.role === "independent_try" && step.practiceTurn.work) return { taskId: step.id, version: PRACTICE_TRY_STUDIO_VERSION, action: null };
  return null;
}

/** The learner-work/v1 envelope a studio response is saved and submitted as. */
export function studioWorkFor(step: Step, response: StudioResponse, responseMode?: LearnerWorkResponseMode): LearnerWork {
  // A practice try has no served options to order a composed response by.
  const task = step.studioTask ?? { action: response.action, options: [] };
  return studioResponseToLearnerWork(task, response, { surfaceId: studioSurfaceId(step), ...(responseMode ? { responseMode } : {}) });
}

/**
 * The `response` payload the answer transaction keeps and scores for a
 * studio submission. A keyed `mark` or `order` becomes the choice index or
 * the order the keyed scorer reads, and a grouped `board` (sort-into-groups,
 * build-the-model) the scene placement (`studioKeyedResponse`); everything
 * else is a plain acknowledgement, so no learner text is copied out of the
 * work envelope.
 */
export function studioScoringInput(step: Step, response: StudioResponse): Record<string, unknown> {
  if (approvedActivityScorer(step)) {
    const keyed = studioKeyedResponse(step, response);
    if (keyed) return keyed;
  }
  return { acknowledged: true };
}

/** Log fields of a studio request: the action and counts. No id, no text. */
export function studioLogFields(step: Step, studio: StudioRequest): Record<string, unknown> {
  return { stepId: step.id, contract: STUDIO_RESPONSE_CONTRACT, taskVersion: studio.version, ...studioResponseShape(studio.response) };
}

/**
 * Saved studio drafts for a resume, by step: the value the client sent,
 * rebuilt from the saved envelope. Only for a step whose studio task is the
 * one the draft was saved against (the record's step digest is the served
 * step's). A draft saved against a step that has since changed is still in
 * `taskSupport.drafts`, with a `conflict` receipt, and is not offered here.
 */
export function studioResumeWire(lesson: { steps: Step[] }, state: LessonShellState): Record<string, StudioDraftWire> {
  const out: Record<string, StudioDraftWire> = {};
  for (const [stepId, record] of Object.entries(taskLedgerOf(state).drafts)) {
    const step = lesson.steps.find((s) => s.id === stepId);
    const wire = step ? studioDraftWire(step, record) : null;
    if (wire) out[stepId] = wire;
  }
  return out;
}

/** A saved studio draft as the client sent it, with the revision it is saved at. */
export interface StudioDraftWire {
  contract: typeof STUDIO_RESPONSE_CONTRACT;
  taskId: string;
  version: number;
  revision: number;
  savedAt: string;
  response: StudioResponse;
}

/** One saved record as a studio draft, or null when it is not one for the task the step is served with now. */
export function studioDraftWire(step: Step, record: TaskDraftRecord | null | undefined): StudioDraftWire | null {
  if (!step.studioTask || !record?.work) return null;
  if (record.stepDigest !== undefined && record.stepDigest !== servedStepDigest(step)) return null;
  const response = learnerWorkToStudioResponse(step.studioTask, record.work);
  if (!response) return null;
  return { contract: STUDIO_RESPONSE_CONTRACT, taskId: step.studioTask.taskId, version: step.studioTask.version, revision: record.revision, savedAt: record.savedAt, response };
}

/* ------------------------------ The reading ------------------------------- */

type CriterionLine = WorkEvidenceBlock["criteria"][number];
type Feedback = WorkEvidenceBlock["feedback"];

interface EvidenceCore {
  rubricId: string | null;
  criteria: CriterionLine[];
  feedback: Feedback;
}

/** The verdict an adapter outcome hands the answer transaction, in the shape the ladder's own outcomes have. */
export interface AdapterOutcome {
  result: "correct" | "incorrect" | "recorded";
  masteryDelta: number;
  starsDelta: number;
  revealHint: null;
  revealAnotherWay: null;
  advance: boolean;
  feedback: string;
}

export type WorkEvidenceReading =
  | ({ kind: "hold"; reasonCode: string; line: string } & EvidenceCore)
  | ({
      kind: "outcome";
      outcome: AdapterOutcome;
      validity: { validity: "valid" | "unscored"; reasonCode: string | null; countsTowardMastery: boolean };
      /** The verdict is an observation record: the receipt's assistance is `observation`. */
      observation: boolean;
      /** The scorer that read the response, when one did. */
      scorer: string | null;
    } & EvidenceCore)
  | { kind: "score" };

export interface WorkEvidenceInput {
  step: Step;
  /** The session state before this attempt. */
  state: LessonShellState;
  /** The work envelope this attempt submits (the studio mapping's, or the request's own); null when it carried none. */
  work: LearnerWork | null;
  /** The studio response, when the request carried one (already checked with `studioRequestRefusal`). */
  studio: StudioResponse | null;
  /** Hints the request reports for this step. */
  hintsUsed: number;
  /** The exposure ledger says this item's answer was modelled to the learner. */
  answerExposed: boolean;
  /** Clarification holds already recorded on this step (`countClarificationHolds`). */
  priorHolds: number;
}

const notRead = (step: Step): CriterionLine[] => (step.activity?.rubric.criteria ?? []).map((criterion) => ({ id: criterion.id, outcome: "not_read" as const }));
const stepTarget = (step: Step): WorkEvidenceTarget => ({ kind: "step", id: step.id });

const recorded = (feedback: string): AdapterOutcome => ({ result: "recorded", masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null, advance: true, feedback });
const unscored = (reasonCode: string) => ({ validity: "unscored" as const, reasonCode, countsTowardMastery: false });

/**
 * A clarification request, or, once the step has taken its holds, the same
 * reading closed unscored: the step advances with the reason it was held
 * for, and it is still never a miss.
 */
function holdOrClose(input: WorkEvidenceInput, reasonCode: string, core: EvidenceCore): WorkEvidenceReading {
  const line = CLARIFICATION_LINES[reasonCode] ?? CLARIFICATION_LINES.blank_response!;
  const feedback: Feedback = core.feedback ?? { criterionId: core.criteria[0]?.id ?? "response", target: stepTarget(input.step), cue: line };
  if (input.priorHolds >= MAX_CLARIFICATION_HOLDS) {
    return { kind: "outcome", outcome: recorded(SAVED_FOR_ANOTHER_CHECK), validity: unscored(reasonCode), observation: false, scorer: null, ...core, feedback: null };
  }
  return { kind: "hold", reasonCode, line, ...core, feedback };
}

/** The credit of a met form, on the tiers the keyed ladder uses: full unaided, half after help or a revision, a quarter after a modelled answer. */
function formCredit(step: Step, input: Pick<WorkEvidenceInput, "state" | "hintsUsed" | "answerExposed">): number {
  const full = step.masteryDelta ?? (step.isCheck ? 12 : 8);
  if (input.answerExposed) return Math.round(full * 0.25);
  const helped = Math.max(input.state.hintLevel, input.hintsUsed) > 0 || input.state.attempts > 0;
  return Math.round(full * (helped ? 0.5 : 1));
}

function readEvidenceFormStep(input: WorkEvidenceInput): WorkEvidenceReading {
  const { step, work } = input;
  const form = step.evidenceForm!;
  const rubricId = evidenceFormTag(form);
  const empty: EvidenceCore = { rubricId, criteria: [], feedback: null };
  // An explicit pass, where the step allows one, is a pass: recorded, never read.
  if (work?.disposition === "skipped") return { kind: "outcome", outcome: recorded(""), validity: unscored("learner_skipped"), observation: false, scorer: null, ...empty };
  // A choice, a tap or an acknowledgement alone never answers a form.
  if (!learnerWorkHasEvidenceFormParts(form, work)) return holdOrClose(input, "form_response_required", empty);

  const definition = definitionFor(form);
  let score: ConstructedResponseScore | null = null;
  if (definition) {
    try {
      score = scoreConstructedResponse(definition, learnerWorkToEvidenceFormResponse(form, work!));
    } catch {
      score = null;
    }
  }
  // No registered definition for this form version, or its scorer failed:
  // the work is kept and waits to be read. Never a miss.
  if (!score) {
    return { kind: "outcome", outcome: recorded(SAVED_FOR_ANOTHER_CHECK), validity: unscored("scorer_unavailable"), observation: false, scorer: null, ...empty };
  }

  const criteria: CriterionLine[] = score.criteria.map((criterion) => ({ id: criterion.id, outcome: criterion.outcome }));
  const pointed = score.feedback;
  const fieldTarget = pointed ? ({ kind: "field", id: pointed.fieldIds[0] ?? form.fields[0]!.id } satisfies WorkEvidenceTarget) : null;
  const core = (feedback: Feedback): EvidenceCore => ({ rubricId, criteria, feedback });
  switch (score.outcome) {
    case "met":
      return {
        kind: "outcome",
        outcome: { result: "correct", masteryDelta: formCredit(step, input), starsDelta: 1, revealHint: null, revealAnotherWay: null, advance: true, feedback: step.feedbackRight ?? ENCOURAGE[0] },
        validity: { validity: "valid", reasonCode: null, countsTowardMastery: true },
        observation: false,
        scorer: score.scorerVersion,
        ...core(null),
      };
    case "not_yet": {
      // First miss: the learner revises on the same form with one cue. A
      // second miss moves on; neither reveals an accepted value.
      const first = input.state.attempts === 0;
      const cue = pointed?.cue ? cueFor(step, pointed.cue, { expectedAnswer: null, choices: null }) : null;
      return {
        kind: "outcome",
        outcome: { result: "incorrect", masteryDelta: 0, starsDelta: 0, revealHint: null, revealAnotherWay: null, advance: !first, feedback: TRY_AGAIN[0] },
        validity: { validity: "valid", reasonCode: "criterion_not_met", countsTowardMastery: false },
        observation: false,
        scorer: score.scorerVersion,
        ...core(pointed && fieldTarget && cue ? { criterionId: pointed.criterionId, target: fieldTarget, cue } : null),
      };
    }
    case "blank":
    case "incomplete": {
      const reasonCode = score.outcome === "blank" ? "blank_response" : "incomplete_response";
      return holdOrClose(input, reasonCode, core(pointed && fieldTarget ? { criterionId: pointed.criterionId, target: fieldTarget, cue: pointed.cue ?? EMPTY_FIELD_CUE } : null));
    }
    case "outside_rubric":
      return { kind: "outcome", outcome: recorded(SAVED_FOR_ANOTHER_CHECK), validity: unscored("outside_rubric_review"), observation: false, scorer: score.scorerVersion, ...core(null) };
  }
}

/**
 * Read one attempt on a step. Pure: it reads the stored step, the session
 * state before the attempt and the submitted work, and it writes nothing.
 * Null: the answer transaction proceeds exactly as it did before C17.
 */
export function readWorkEvidence(input: WorkEvidenceInput): WorkEvidenceReading | null {
  const { step, studio } = input;
  if (!hasEvidenceBinding(step)) return null;
  if (step.evidenceForm) return readEvidenceFormStep(input);

  const scorer = approvedActivityScorer(step);
  const rubricId = step.activity?.rubric.id ?? null;
  const core: EvidenceCore = { rubricId, criteria: notRead(step), feedback: null };
  const outcome = (line: string, reasonCode: string, observation = false): WorkEvidenceReading => ({ kind: "outcome", outcome: recorded(line), validity: unscored(reasonCode), observation, scorer: null, ...core });

  // A stored activity that calls itself keyed under a template this build
  // does not hold has no approved scorer: kept, never scored, never a miss.
  if (step.activity?.responseBinding.scoring === "keyed" && !scorer) return outcome(SAVED_FOR_ANOTHER_CHECK, "scorer_unavailable");

  if (!studio) {
    // A plain response. A keyed activity is scored as before and gains its
    // criterion feedback; an unscored one keeps its existing path.
    return scorer ? { kind: "score" } : null;
  }

  const task = step.studioTask!;
  if (studio.action === "observe") {
    const reading = studioObservationReading(studio);
    return outcome(reading.observed ? OBSERVATION_SAVED : OBSERVATION_NOT_MADE, reading.reasonCode, reading.observed);
  }
  const starter = step.activity && step.activity.starter.parts.length > 0 && (studio.action === "model" || studio.action === "board") ? { parts: step.activity.starter.parts, surfaceId: studioSurfaceId(step) } : null;
  const facts = studioResponseFacts(task, studio, starter);
  if (facts.mismatch) return holdOrClose(input, "response_not_on_served_task", core);

  if (scorer) {
    if (facts.blank) return holdOrClose(input, "blank_response", core);
    if (facts.unchangedSeed) return holdOrClose(input, "unchanged_starter", core);
    // A mark needs exactly one choice; an order every item; a grouped board
    // every piece placed once. Anything less is held, never a miss.
    if (!studioKeyedResponse(step, studio)) return holdOrClose(input, studio.action === "mark" ? "one_choice_needed" : "incomplete_response", core);
    return { kind: "score" };
  }

  // No approved scorer reads this response. `evidence` on the task is the
  // ceiling: `review` work is kept for a person; anything else is practice.
  if (task.evidence !== "review") return outcome(PRACTICE_SAVED, "studio_practice");
  // A sketch whose only content is strokes holds nothing the server can
  // keep for review. It is not held: a drawing step can always be left.
  if (facts.blank && studio.action === "sketch") return outcome(PRACTICE_SAVED, "studio_practice");
  if (facts.blank) return holdOrClose(input, "blank_response", core);
  if (facts.unchangedSeed) return holdOrClose(input, "unchanged_starter", core);
  return outcome(SAVED_FOR_ANOTHER_CHECK, "rubric_review_pending");
}

/* --------------------------- Criterion feedback --------------------------- */

/**
 * One cue, cleared by the release decision against the item's own key. A
 * candidate that would state, encode or single out the answer is replaced by
 * the reviewed neutral line for the rung.
 */
function cueFor(step: Step, candidate: string, keyed: { expectedAnswer: string | null; choices: readonly string[] | null }): string {
  const released = releaseOrNeutralCue(candidate, {
    item: { itemId: `lesson-step:${step.id}`, problemText: step.prompt, expectedAnswer: keyed.expectedAnswer, choices: keyed.choices },
    displayed: [],
    learnerText: null,
    rung: "prompt",
  });
  return released.text.slice(0, 400);
}

/** The keyed answer of a step as text, for the release decision only. Never returned to a caller outside this module. */
function keyedAnswerText(step: Step): { expectedAnswer: string | null; choices: readonly string[] | null } {
  if (step.choices?.length) {
    const keyed = correctChoiceIndexes(step.choices).map((index) => step.choices![index]!.t);
    return { expectedAnswer: keyed.join("; ") || null, choices: step.choices.map((choice) => choice.t) };
  }
  if (step.items?.length && step.answer?.length) return { expectedAnswer: step.answer.map((index) => step.items![index]?.t ?? "").join(", "), choices: null };
  // A grouped board: the key is which group each item or part belongs to.
  const content = step.activity?.content;
  if (content?.items?.length && content.groups?.length) {
    const groupLabel = new Map(content.groups.map((group) => [group.id, group.label]));
    return { expectedAnswer: content.items.map((item) => `${item.label}: ${groupLabel.get(item.group) ?? ""}`).join("; "), choices: null };
  }
  if (content?.parts?.length) return { expectedAnswer: content.parts.map((part) => `${part.label}: ${part.role}`).join("; "), choices: null };
  return { expectedAnswer: null, choices: null };
}

/**
 * The criterion reading of a keyed generated activity the existing scorer
 * just scored. On a miss it points to the learner's own mark and gives one
 * cue: the hint the ladder revealed for this miss, else the task in its
 * simplest wording, each cleared against the key.
 */
export function scoredWorkEvidence(step: Step, response: Record<string, unknown>, outcome: { result: string; revealHint: string | null }, opts: { studio?: boolean } = {}): EvidenceCore {
  const criterionId = step.activity?.rubric.criteria[0]?.id ?? "keyed";
  const rubricId = step.activity?.rubric.id ?? null;
  if (outcome.result === "correct") return { rubricId, criteria: [{ id: criterionId, outcome: "met" }], feedback: null };
  if (outcome.result !== "incorrect" && outcome.result !== "support") return { rubricId, criteria: [{ id: criterionId, outcome: "not_read" }], feedback: null };
  const candidate = outcome.revealHint ?? step.studioTask?.feedbackCue ?? step.simplePrompt ?? step.prompt;
  // A grouped board's miss names the learner's own piece by the id the studio client holds.
  const target = studioMissTarget(step, keyedMissTarget(step, response), { studio: opts.studio === true }) ?? stepTarget(step);
  return { rubricId, criteria: [{ id: criterionId, outcome: "not_met" }], feedback: { criterionId, target, cue: cueFor(step, candidate, keyedAnswerText(step)) } };
}

/**
 * The answer response's `workEvidence` block, from the adapter's reading and
 * the receipt the transaction just built. `outcome` and the studio
 * `disposition` are projections of that receipt, never a second verdict.
 */
export function workEvidenceBlock(step: Step, receipt: Pick<LearnerWorkReceipt, "status" | "reasonCode">, core: EvidenceCore, studio: boolean): WorkEvidenceBlock {
  const task = step.studioTask;
  return {
    contractVersion: WORK_EVIDENCE_CONTRACT_VERSION,
    outcome: learnerWorkEvidenceOutcome(receipt),
    rubricId: core.rubricId,
    criteria: core.criteria,
    feedback: core.feedback,
    ...(studio && task
      ? {
          studio: {
            contract: STUDIO_RESPONSE_CONTRACT,
            taskId: task.taskId,
            version: task.version,
            disposition: studioDispositionOf(receipt),
            ...(core.feedback ? { feedbackCue: core.feedback.cue } : {}),
          },
        }
      : {}),
  };
}

/* ---------------------------------- Holds --------------------------------- */

/** Clarification holds already recorded on this step of this session (their verdict rows say so). */
export async function countClarificationHolds(tx: any, sessionId: string, stepId: string): Promise<number> {
  const rows: Array<{ payload: unknown }> = await tx
    .select({ payload: lessonShellEvents.payload })
    .from(lessonShellEvents)
    .where(and(eq(lessonShellEvents.lessonSessionId, sessionId), eq(lessonShellEvents.stepId, stepId), eq(lessonShellEvents.eventType, "response_recorded")));
  return rows.filter((row) => {
    const verdict = (row.payload as { verdict?: { advance?: unknown; workEvidence?: { outcome?: unknown } } } | null)?.verdict;
    return verdict?.advance === false && verdict.workEvidence?.outcome === "clarification_requested";
  }).length;
}
