/**
 * aivo.lesson.v1 studio work: the step ledger, the save transition, the
 * check's scorer and verdict, and the journey cursor (order LS-3). Pure:
 * the routes read and write the rows and call these under the session lock.
 *
 * Container. A studio generation's work lives in the lesson session the
 * publication transaction created for it (`lesson_sessions`, with
 * `session_data.format = "LESSON_STUDIO_V1"`). That row is what Today binds
 * to (`task_occurrence_id`, `assignment_id`), what usage metering and the
 * completion projection read, and what learning-svc exports and erases; the
 * check attempts are `lesson_shell_events` rows of that session (event type
 * `studio_check`, the attempt key as `client_event_id`), under the same
 * export and erasure. The ledger of each step (revisions, digests, the
 * checked attempt and the receipts, all `learner-work/v1`) is in
 * `session_data.studio.steps`, keyed by the step's own occurrence.
 *
 * Strokes. The screens' `Session` is kept whole, strokes included, in
 * `lesson_studio_step_work` (one row per session and step occurrence, at
 * most 512 KiB, tenant-isolated, under the erasure fence, exported and
 * erased with the learner's learning data). The scratch-pad artifact store
 * is not used: its artifacts are page strokes with pressure in a scratch-pad
 * session, an artifact part is work only with a learner-confirmed
 * interpretation, and C5 refuses a check over an unconfirmed one, so a
 * sketch stored there could never be checked. A sketch is never scored
 * here anyway (no scorer reads strokes; `strokeCount` is never evidence).
 */
import { createHash } from "node:crypto";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  classifyLearnerWork,
  learnerWorkAssistance,
  learnerWorkEvidenceOutcome,
  scoreConstructedResponse,
  studioResponseToLearnerWork,
  canonicalLearnerWorkResponse,
  type ConstructedResponseDefinition,
  type LearnerWork,
  type LearnerWorkReceipt,
  type LearnerWorkResponseMode,
  type LearnerWorkVerdictFacts,
} from "@aivo/lesson-shell";
import {
  learnerWorkInputModeFor,
  studioCheckStatusFor,
  studioResponseFromWork,
  studioTransferOffered,
  studioWorkShowsWork,
  type StudioCheck,
  type StudioEvidenceCeiling,
  type StudioResponseMode,
  type StudioSession,
  type StudioSubmittedWork,
  type StudioWork,
} from "@aivo/lesson-studio";
import type { ServedLessonDelivery } from "./generated-studio-v1/src/core/projectServedLesson.js";
import type { StudioHostKey, StudioModelConstraint } from "./lesson-studio-plan.js";
import { SUBJECT_CHECKER_VERSION, checkSubjectResponse, type SubjectCheckResult } from "@aivo/scoring";

export const STUDIO_HOST_KEY_SCORER = "aivo.studio-host-key/1" as const;
export const STUDIO_CHECK_EVENT = "studio_check" as const;
export const STUDIO_ADVANCE_EVENT = "studio_advance" as const;
export const STUDIO_COMPLETION_EVENT = "studio_completion" as const;
export const STUDIO_REVIEW_EVENT = "studio_review" as const;

const sha = (value: string) => `sha256:${createHash("sha256").update(value).digest("hex")}`;

export function canonical(value: unknown): string {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const record = value as Record<string, unknown>;
    return `{${Object.keys(record)
      .filter((key) => record[key] !== undefined)
      .sort()
      .map((key) => `${JSON.stringify(key)}:${canonical(record[key])}`)
      .join(",")}}`;
  }
  return JSON.stringify(value);
}

/* --------------------------------- Ledger --------------------------------- */

export interface StudioCheckedAttempt {
  attemptKey: string;
  revision: number;
  workDigest: string | null;
  receipt: LearnerWorkReceipt;
  check: StudioCheck;
  hintUsed: boolean;
  at: string;
}

export interface StudioStepLedger {
  /** The saved revision of the step's Session (0 = nothing saved). */
  revision: number;
  savedAt: string | null;
  /** Digest of the learner-owned part of the saved Session: a retried save is recognised by it. */
  sessionDigest: string | null;
  /** The learner-work/v1 digest of the saved `work` (what a check reads). */
  workDigest: string | null;
  inputMode?: LearnerWorkResponseMode;
  hintUsed: boolean;
  /** The latest checked attempt. */
  checked: StudioCheckedAttempt | null;
  /** The first checked attempt (the screens' `first`). */
  first: { attemptKey: string } | null;
  attempts: number;
}

export function emptyLedger(): StudioStepLedger {
  return { revision: 0, savedAt: null, sessionDigest: null, workDigest: null, hintUsed: false, checked: null, first: null, attempts: 0 };
}

export function ledgerOf(steps: Record<string, unknown> | undefined, occurrenceId: string): StudioStepLedger {
  const raw = steps?.[occurrenceId] as StudioStepLedger | undefined;
  return raw && typeof raw === "object" ? { ...emptyLedger(), ...raw } : emptyLedger();
}

/** The learner-owned part of a Session (the server owns `check`, `first`, `last`). */
export function learnerOwned(session: StudioSession): Omit<StudioSession, "check" | "first" | "last"> {
  const { check: _c, first: _f, last: _l, ...rest } = session;
  void _c;
  void _f;
  void _l;
  return rest;
}

export const sessionDigestOf = (session: StudioSession): string => sha(canonical(learnerOwned(session)));

/** The submitted form of a Work: no private source marks. */
export function submittedWork(work: StudioWork): StudioSubmittedWork {
  const { sourceMarks: _s, ...rest } = work;
  void _s;
  return rest;
}

/* ----------------------------- learner-work/v1 ---------------------------- */

export interface StudioStepFacts {
  delivery: ServedLessonDelivery;
  stepIndex: number;
  evidence: StudioEvidenceCeiling;
  lessonSessionId: string;
  planVersion: number;
}

/**
 * The learner-work/v1 envelope of a step's work, through the C17 adapter
 * (`studioResponseFromWork`, then `studioResponseToLearnerWork`). Null when
 * the work has no faithful value in the response union (it stays in the
 * stored Session).
 */
export function learnerWorkOf(step: StudioStepFacts, work: StudioSubmittedWork, ctx: { inputMode?: StudioResponseMode; observerRole?: "adult" | "partner" }): LearnerWork | null {
  const studio = step.delivery.studio;
  const response = studioResponseFromWork(studio.tool, work, { optionIds: studio.options.map((o) => o.id), ...(ctx.inputMode ? { inputMode: ctx.inputMode } : {}), ...(ctx.observerRole ? { observerRole: ctx.observerRole } : {}) });
  if (!response) return null;
  try {
    return studioResponseToLearnerWork(
      { action: studio.tool, options: studio.options.map((o) => ({ id: o.id, label: o.label })) } as never,
      response,
      { surfaceId: step.delivery.occurrenceId, ...(ctx.inputMode ? { responseMode: learnerWorkInputModeFor(ctx.inputMode) as LearnerWorkResponseMode } : {}) },
    );
  } catch {
    return null;
  }
}

/** `sha256:<hex>` of the work: the learner-work/v1 response digest when it maps, else of the canonical Work. */
export function workDigestOf(step: StudioStepFacts, work: StudioSubmittedWork, ctx: { inputMode?: StudioResponseMode; observerRole?: "adult" | "partner" }): string {
  const envelope = learnerWorkOf(step, work, ctx);
  return envelope ? sha(canonicalLearnerWorkResponse(envelope)) : sha(canonical({ contract: "aivo.lesson-work.v1/work", work }));
}

const receiptMode = (mode: StudioResponseMode | undefined): { inputMode?: LearnerWorkResponseMode } => (mode ? { inputMode: learnerWorkInputModeFor(mode) as LearnerWorkResponseMode } : {});

export function draftReceipt(step: StudioStepFacts, ledger: StudioStepLedger, status: "draft" | "conflict", reasonCode: string | null, now: string): LearnerWorkReceipt {
  return {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status,
    lessonSessionId: step.lessonSessionId,
    stepId: step.delivery.occurrenceId,
    binding: { itemKey: null, itemVersion: null, planVersion: step.planVersion },
    revision: ledger.revision,
    workDigest: ledger.workDigest,
    stimulus: null,
    attemptKey: null,
    revisedFrom: ledger.checked ? { attemptKey: ledger.checked.attemptKey, revision: ledger.checked.revision, workDigest: ledger.checked.workDigest } : null,
    countsTowardMastery: false,
    reasonCode,
    recordedAt: ledger.savedAt ?? now,
    ...(ledger.inputMode ? { inputMode: ledger.inputMode } : {}),
  };
}

/** The receipt of the saved work as it stands: its check's when checked and unchanged since, else the draft's. */
export function currentReceipt(step: StudioStepFacts, ledger: StudioStepLedger, now: string): LearnerWorkReceipt | null {
  if (ledger.revision === 0) return null;
  if (ledger.checked && ledger.checked.workDigest === ledger.workDigest) return ledger.checked.receipt;
  return draftReceipt(step, ledger, "draft", null, now);
}

/* --------------------------------- Scoring -------------------------------- */

const lower = (text: string) => text.toLowerCase().normalize("NFKC");

/** Which option each identifying entry names: exactly one option per entry, or null. */
function mapEntries(options: ReadonlyArray<{ id: string; label: string }>, entries: readonly string[]): string[] | null {
  const ids: string[] = [];
  for (const entry of entries) {
    const hits = options.filter((option) => lower(option.label).includes(lower(entry)));
    if (hits.length !== 1) return null;
    ids.push(hits[0]!.id);
  }
  return new Set(ids).size === ids.length ? ids : null;
}

/** The host quantity each option names (every option must name exactly one), or null. */
function mapQuantities(options: ReadonlyArray<{ id: string; label: string }>, key: StudioHostKey): Map<string, number> | null {
  if (!key.quantities?.length || options.length === 0) return null;
  const out = new Map<string, number>();
  for (const option of options) {
    const hits = key.quantities.filter((q) => q.referent.some((word) => lower(option.label).includes(lower(word))));
    if (hits.length !== 1) return null;
    out.set(option.id, hits[0]!.value);
  }
  return out;
}

/** Each constraint's terms as counter ids (every term must name exactly one counter), or null. */
function mapConstraints(options: ReadonlyArray<{ id: string; label: string }>, constraints: readonly StudioModelConstraint[]): Array<{ terms: Array<{ id: string; coefficient: number }>; op: StudioModelConstraint["op"]; value: number }> | null {
  const out: Array<{ terms: Array<{ id: string; coefficient: number }>; op: StudioModelConstraint["op"]; value: number }> = [];
  for (const constraint of constraints) {
    const terms: Array<{ id: string; coefficient: number }> = [];
    for (const term of constraint.terms) {
      const hits = options.filter((option) => term.referent.some((word) => lower(option.label).includes(lower(word))));
      if (hits.length !== 1) return null;
      terms.push({ id: hits[0]!.id, coefficient: term.coefficient });
    }
    out.push({ terms, op: constraint.op, value: constraint.value });
  }
  return out;
}

/** Whether recorded counts keep one constraint. An unset counter reads as 0. */
function keeps(constraint: { terms: Array<{ id: string; coefficient: number }>; op: StudioModelConstraint["op"]; value: number }, counts: Readonly<Record<string, number>>): boolean {
  const total = constraint.terms.reduce((sum, term) => sum + term.coefficient * (counts[term.id] ?? 0), 0);
  return constraint.op === "eq" ? total === constraint.value : constraint.op === "le" ? total <= constraint.value : total >= constraint.value;
}

export type StudioScore =
  | { scorer: null }
  | { scorer: string; outcome: "met" | "not_met" | "outside_rubric"; feedback?: string; subject?: StudioSubjectCheck };

/** LS2: a subject checker's misconception code and what to do on the next try. */
type StudioSubjectCheck = { misconception: string | null; revisionPrompt: string | null };

/** One cue from a subject checker's feedback: what is right, the first fix, one hint. */
function subjectFeedbackText(feedback: SubjectCheckResult["feedback"]): string {
  return [feedback.right, feedback.fix, feedback.hint].filter((part): part is string => Boolean(part)).join(" ").slice(0, 800);
}

/**
 * The real scorer for a step, when one exists: the host key (`model`,
 * `board`, `mark`, `order`) or the registered constructed-response
 * definition (`compose`, field by field in served order). A step with
 * neither has no scorer, and its work is never scored here.
 */
export function scoreStudioStep(studio: ServedLessonDelivery["studio"], work: StudioSubmittedWork, key: StudioHostKey | null, definition: ConstructedResponseDefinition | null): StudioScore {
  const options = studio.options;
  switch (studio.tool) {
    case "model": {
      // Exact quantities, held constraints, or both. Several models can keep
      // the constraints; each of them is met.
      const values = key?.quantities?.length ? mapQuantities(options, key) : null;
      const constraints = key?.constraints?.length ? mapConstraints(options, key.constraints) : null;
      if ((key?.quantities?.length && !values) || (key?.constraints?.length && !constraints) || (!values && !constraints)) return { scorer: null };
      const met =
        work.recordedCounts &&
        (!values || [...values].every(([id, value]) => (work.quantities[id] ?? 0) === value)) &&
        (!constraints || constraints.every((constraint) => keeps(constraint, work.quantities)));
      return { scorer: STUDIO_HOST_KEY_SCORER, outcome: met ? "met" : "not_met" };
    }
    case "board": {
      const values = key ? mapQuantities(options, key) : null;
      if (!values) return { scorer: null };
      const counts = new Map<string, number>();
      for (const piece of Object.values(work.cells)) counts.set(piece, (counts.get(piece) ?? 0) + 1);
      const met = [...values].every(([id, value]) => (counts.get(id) ?? 0) === value);
      return { scorer: STUDIO_HOST_KEY_SCORER, outcome: met ? "met" : "not_met" };
    }
    case "mark": {
      const correct = key?.choices?.correct ? mapEntries(options, key.choices.correct) : null;
      if (!correct) return { scorer: null };
      const chosen = new Set(work.selected);
      const met = chosen.size === correct.length && correct.every((id) => chosen.has(id));
      return { scorer: STUDIO_HOST_KEY_SCORER, outcome: met ? "met" : "not_met" };
    }
    case "order": {
      const sequence = key?.sequence ? mapEntries(options, key.sequence) : null;
      if (!sequence || sequence.length !== options.length) return { scorer: null };
      const met = work.ordered.length === sequence.length && sequence.every((id, index) => work.ordered[index] === id);
      return { scorer: STUDIO_HOST_KEY_SCORER, outcome: met ? "met" : "not_met" };
    }
    case "sketch": {
      // S5: a sketch is scored on the learner's description of it; strokes are never evidence.
      if (!key?.subject || !work.description.trim()) return { scorer: null };
      const checked = checkSubjectResponse(key.subject, work.description);
      if (checked.outcome === "blank") return { scorer: null };
      return {
        scorer: SUBJECT_CHECKER_VERSION,
        outcome: checked.outcome,
        feedback: subjectFeedbackText(checked.feedback),
        subject: { misconception: checked.misconception, revisionPrompt: checked.revisionPrompt?.slice(0, 800) ?? null },
      };
    }
    case "compose": {
      if (!definition && key?.subject) {
        // LS2: the subject-native checker reads the written fields in served order.
        const text = options.map((option) => work.fields[option.id] ?? "").join("\n");
        const checked = checkSubjectResponse(key.subject, text);
        if (checked.outcome === "blank") return { scorer: null };
        return {
          scorer: SUBJECT_CHECKER_VERSION,
          outcome: checked.outcome,
          feedback: subjectFeedbackText(checked.feedback),
          subject: { misconception: checked.misconception, revisionPrompt: checked.revisionPrompt?.slice(0, 800) ?? null },
        };
      }
      if (!definition && key?.utterances?.length) return scoreUtterance(key.utterances, options.map((option) => work.fields[option.id] ?? "").join(" "));
      if (!definition) return { scorer: null };
      const fields = definition.fields;
      if (fields.length !== options.length || fields.some((f) => f.kind !== "text" && f.kind !== "number")) return { scorer: null };
      const values = Object.fromEntries(fields.map((field, index) => [field.id, { kind: field.kind, value: work.fields[options[index]!.id] ?? "" }]));
      const score = scoreConstructedResponse(definition, { values } as never);
      return { scorer: "constructed-response-scorer/1", outcome: score.outcome === "met" ? "met" : score.outcome === "outside_rubric" ? "outside_rubric" : "not_met" };
    }
    default:
      return { scorer: null };
  }
}

export const STUDIO_UTTERANCE_SCORER = "studio-utterance-match/1" as const;

const utteranceWords = (text: string): string[] =>
  text.toLowerCase().normalize("NFKD").replace(/[\u0300-\u036f]/g, "").replace(/[^\p{L}\p{N}\s]/gu, " ").split(/\s+/).filter(Boolean);

/**
 * S5 ink / spoken compose: met when the written or transcribed answer says
 * every word of one expected utterance, in order (other words may sit
 * between). A miss names the first word to fix, never the whole answer.
 */
function scoreUtterance(utterances: readonly string[], said: string): StudioScore {
  const words = utteranceWords(said);
  if (words.length === 0) return { scorer: null };
  let best: { missing: string | null; matched: number; total: number } | null = null;
  for (const utterance of utterances) {
    const expected = utteranceWords(utterance);
    if (expected.length === 0) continue;
    let at = 0;
    let matched = 0;
    let missing: string | null = null;
    for (const word of expected) {
      const found = words.indexOf(word, at);
      if (found === -1) {
        missing ??= word;
        continue;
      }
      matched += 1;
      at = found + 1;
    }
    if (!missing) return { scorer: STUDIO_UTTERANCE_SCORER, outcome: "met" };
    if (!best || matched / expected.length > best.matched / best.total) best = { missing, matched, total: expected.length };
  }
  if (!best) return { scorer: null };
  const partial = best.matched > 0;
  return {
    scorer: STUDIO_UTTERANCE_SCORER,
    outcome: "not_met",
    feedback: partial ? "Part of your answer matches. Listen to the model again and say the whole thing." : "Your answer does not match the words yet. Listen to the model again, then try once more.",
    subject: {
      misconception: partial ? "utterance_incomplete" : "utterance_mismatch",
      revisionPrompt: partial ? "Listen once more and try again, saying every word in order." : "Listen to the model, then say or write the same words.",
    },
  };
}

/* ------------------------------ Adult review ------------------------------ */

/** Reason codes a receipt waits on an adult for (C17). */
export const STUDIO_ADULT_REVIEW_PENDING_REASONS = ["adult_review_pending", "outside_rubric_review"] as const;

export type StudioAdultReviewDecision = "accept" | "revise";

/**
 * S5: an authorized adult's resolution of work that waited for review. Accept
 * records the work as supported (an adult's reading, never mastery credit);
 * revise sends it back to the learner with the adult's note as the prompt.
 */
export function adultReviewedAttempt(
  checked: StudioCheckedAttempt,
  input: { decision: StudioAdultReviewDecision; note: string | null; now: string },
): StudioCheckedAttempt {
  const accepted = input.decision === "accept";
  const core: LearnerWorkReceipt = {
    ...checked.receipt,
    status: accepted ? "supported" : "submitted",
    reasonCode: accepted ? "adult_review_accepted" : "adult_review_revise",
    countsTowardMastery: false,
    recordedAt: input.now,
  };
  const receipt: LearnerWorkReceipt = core.evidence ? { ...core, evidence: { ...core.evidence, outcome: learnerWorkEvidenceOutcome(core) } } : core;
  const status = studioCheckStatusFor(receipt);
  const note = input.note?.trim().slice(0, 800) || null;
  const check: StudioCheck = accepted
    ? { status, message: note ?? "An adult reviewed your work and accepted it." }
    : { status, message: note ?? "An adult looked at your work. Make a change and check it again.", subject: { misconception: "adult_review_revise", revisionPrompt: note ?? "Make a change and check it again." } };
  return { ...checked, receipt, check, at: input.now };
}

/* --------------------------------- Verdict -------------------------------- */

const wordCount = (text: string): number => text.trim().split(/\s+/).filter(Boolean).length;

/**
 * S5: unscored sketch, ink and spoken work still gets a typed next step. When
 * a piece the reviewer needs is missing, the learner is asked to revise;
 * otherwise the work waits for review and the prompt says how to strengthen it.
 */
function unscoredWorkGuidance(
  studio: ServedLessonDelivery["studio"],
  work: StudioSubmittedWork,
  inputMode: string | null | undefined,
): { subject: StudioSubjectCheck; revise: boolean } | null {
  const written = studio.options.map((option) => work.fields[option.id] ?? "").join(" ");
  if (studio.tool === "sketch") {
    if (!work.description.trim()) {
      return { revise: true, subject: { misconception: "sketch_unexplained", revisionPrompt: "Add a sentence that tells what your sketch shows and why." } };
    }
    if (wordCount(work.description) < 4) {
      return { revise: true, subject: { misconception: "explanation_too_short", revisionPrompt: "Say more about your sketch: name each part and how it shows your answer." } };
    }
    return { revise: false, subject: { misconception: null, revisionPrompt: "Check that every part of your sketch is labelled. You can still change it before it is reviewed." } };
  }
  if (studio.tool !== "compose") {
    return { revise: false, subject: { misconception: null, revisionPrompt: "Look over your work once more and fix anything that does not match the task. You can still change it before it is reviewed." } };
  }
  if (inputMode === "ink" && !written.trim()) {
    return { revise: true, subject: { misconception: "ink_unreadable", revisionPrompt: "Write your answer in words or numbers in the answer box so it can be checked." } };
  }
  if (inputMode === "dictate" && wordCount(written) < 4) {
    return { revise: true, subject: { misconception: "spoken_answer_too_short", revisionPrompt: "Say a little more: tell your answer and one reason for it." } };
  }
  if (inputMode !== "ink" && inputMode !== "dictate" && wordCount(written) < 3) {
    return { revise: false, subject: { misconception: "answer_too_short", revisionPrompt: "Write a little more: give your answer and one reason for it." } };
  }
  if (inputMode === "ink" || inputMode === "dictate" || written.trim()) {
    return { revise: false, subject: { misconception: null, revisionPrompt: "Read your answer back and check it answers the question. You can still change it before it is reviewed." } };
  }
  return null;
}

export interface StudioVerdictInput {
  step: StudioStepFacts;
  work: StudioSubmittedWork;
  ledger: StudioStepLedger;
  attemptKey: string;
  hintUsed: boolean;
  inputMode?: StudioResponseMode;
  /** Who is checking: the learner, or an adult (who alone may record an observation). */
  callerIsLearner: boolean;
  key: StudioHostKey | null;
  definition: ConstructedResponseDefinition | null;
  rubricId: string;
  now: string;
}

export interface StudioVerdict {
  /** False: nothing to check, no attempt recorded. */
  attempt: boolean;
  receipt: LearnerWorkReceipt;
  check: StudioCheck;
  workDigest: string | null;
  scorer: string | null;
  /** The learner-work/v1 envelope that was checked, when the work maps. */
  envelope: LearnerWork | null;
}

/**
 * The verdict on the STORED work of one step. Never reads a request body:
 * the route has already required the request's work to be the stored
 * revision. Rules kept from C5, C17 and CR-A: a step is scored only with a
 * real scorer; without one the work is practice or pending review by the
 * step's evidence ceiling; an observation is supported at most and only from
 * an adult; the learner's own report on an observe step waits for review;
 * blank work (an untouched surface, unrecorded counters, an unchanged
 * starter) records no attempt; a hint or an earlier checked attempt makes a
 * met response supported, never independent.
 */
export function studioVerdict(input: StudioVerdictInput): StudioVerdict {
  const { step, work, ledger } = input;
  const studio = step.delivery.studio;
  const observer = studio.tool === "observe" && !input.callerIsLearner && work.support !== "" ? ("adult" as const) : undefined;
  const envelope = learnerWorkOf(step, work, { ...(input.inputMode ? { inputMode: input.inputMode } : {}), ...(observer ? { observerRole: observer } : {}) });
  const workDigest = ledger.workDigest;
  if (!studioWorkShowsWork(studio.tool, work)) {
    return { attempt: false, receipt: { ...draftReceipt(step, ledger, "draft", null, input.now) }, check: { status: "empty", message: "" }, workDigest, scorer: null, envelope };
  }
  const priorAttempts = ledger.attempts;
  const hintsUsed = input.hintUsed ? 1 : 0;
  const assistance = learnerWorkAssistance({ hintsUsed, priorAttempts, answerExposed: false, adultObservation: Boolean(observer), inputMode: input.inputMode ? learnerWorkInputModeFor(input.inputMode) : null });
  const base: Omit<LearnerWorkVerdictFacts, "result" | "masteryDelta"> = { hintsUsed, priorAttempts, answerExposed: false, practiceOnly: false, disposition: "response", ...(assistance ? { assistance } : {}) };
  let facts: LearnerWorkVerdictFacts;
  let scorer: string | null = null;
  let workFeedback: string | null = null;
  let workSubject: StudioSubjectCheck | null = null;
  let revisionNeeded = false;
  if (step.evidence === "practice") {
    facts = { ...base, result: "recorded", masteryDelta: 0, validity: "unscored", reasonCode: "practice_only", countsTowardMastery: false };
  } else if (studio.tool === "observe") {
    // An adult's record is an observation; the learner's own report waits for an adult to review it.
    facts = observer
      ? { ...base, result: "recorded", masteryDelta: 0, reasonCode: "assisted_observation", countsTowardMastery: false }
      : { ...base, result: "accepted", masteryDelta: 0, reasonCode: "adult_review_pending", countsTowardMastery: false };
  } else {
    const score = scoreStudioStep(studio, work, input.key, input.definition);
    if (score.scorer !== null && score.feedback) workFeedback = score.feedback;
    if (score.scorer !== null && score.subject) workSubject = score.subject;
    if (score.scorer === null) {
      facts = { ...base, result: "accepted", masteryDelta: 0, reasonCode: "adult_review_pending", countsTowardMastery: false };
      const guidance = unscoredWorkGuidance(studio, work, input.inputMode);
      if (guidance) {
        workSubject = guidance.subject;
        workFeedback = guidance.subject.revisionPrompt;
        revisionNeeded = guidance.revise;
        // S5: incomplete work goes back to the learner, not to an adult; the
        // receipt says so too, so its check status reads "revise".
        if (guidance.revise) facts = { ...base, result: "incorrect", masteryDelta: 0, reasonCode: "revision_requested", countsTowardMastery: false };
      }
    } else if (score.outcome === "outside_rubric") {
      scorer = score.scorer;
      facts = { ...base, result: "accepted", masteryDelta: 0, reasonCode: "outside_rubric_review", countsTowardMastery: false };
    } else {
      scorer = score.scorer;
      const met = score.outcome === "met";
      facts = { ...base, result: met ? "correct" : "incorrect", masteryDelta: met ? 1 : 0, reasonCode: met ? null : "criteria_not_met", countsTowardMastery: met };
    }
  }
  const classified = classifyLearnerWork(facts);
  const receiptCore: LearnerWorkReceipt = {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status: classified.status,
    lessonSessionId: step.lessonSessionId,
    stepId: step.delivery.occurrenceId,
    binding: { itemKey: null, itemVersion: null, planVersion: step.planVersion },
    revision: ledger.revision,
    workDigest,
    stimulus: null,
    attemptKey: input.attemptKey,
    revisedFrom: ledger.checked ? { attemptKey: ledger.checked.attemptKey, revision: ledger.checked.revision, workDigest: ledger.checked.workDigest } : null,
    countsTowardMastery: classified.countsTowardMastery,
    reasonCode: classified.reasonCode,
    recordedAt: input.now,
    ...(assistance ? { assistance } : {}),
    ...receiptMode(input.inputMode),
  };
  const receipt: LearnerWorkReceipt = {
    ...receiptCore,
    evidence: {
      outcome: learnerWorkEvidenceOutcome(receiptCore),
      content: { kind: "studio_task", id: `${step.delivery.generationId}/${studio.id}`.slice(0, 200), version: 1 },
      servedDigest: sha(canonical(step.delivery)),
      rubricId: input.rubricId,
      scorer,
      method: {
        surfaceId: step.delivery.occurrenceId.slice(0, 200),
        carrier: studio.tool,
        mode: input.inputMode ? (learnerWorkInputModeFor(input.inputMode) as LearnerWorkResponseMode) : null,
        route: input.inputMode && step.delivery.presentation.inputModes.includes(input.inputMode) ? "primary" : "other",
      },
    },
  };
  // D-18/S5: the check status is the receipt's own; a revision request is never stamped on an accepted receipt.
  const status = studioCheckStatusFor(receipt);
  if (revisionNeeded && status !== "revise") throw new Error("lesson-studio-work: a revision request must carry a revise receipt");
  // One cue: the step's own reviewed feedback, a question about the learner's work. It states no result.
  // A subject checker's cue names what this work got right and what to fix first.
  return { attempt: true, receipt, check: { status, message: status === "empty" ? "" : (workFeedback ?? studio.feedback), ...(workSubject && status !== "empty" ? { subject: workSubject } : {}) }, workDigest, scorer, envelope };
}

export { studioTransferOffered };

/* --------------------------------- Journey -------------------------------- */

/** Whether the saved work of a step has a checked attempt the cursor may advance on. */
export function stepAdvanceable(ledger: StudioStepLedger): boolean {
  if (!ledger.checked || ledger.checked.workDigest !== ledger.workDigest) return false;
  const status = ledger.checked.check.status;
  return status === "matched" || status === "review";
}
