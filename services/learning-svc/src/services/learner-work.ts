/**
 * learner-work/v1 runtime for the lesson shell (learning-svc).
 *
 * The learner's actual work is saved and submitted through the stores that
 * already exist. There is no second one:
 *   - a DRAFT lives in the session row's task ledger
 *     (`state.taskSupport.drafts[stepId]`, a `TaskDraftRecord`), written by
 *     `PUT /lesson-shell/:sessionId/task-draft` under the session lock with
 *     the same optimistic `baseRevision` as before. The record now also
 *     holds the `work` envelope, and a step no longer has to be a
 *     task-support step to have one;
 *   - a SUBMISSION is the answer attempt. The attempt row keeps the
 *     submitted work and its link to the work it revises; the verdict row
 *     keeps the receipt. Both are written in the answer transaction, so one
 *     accepted submission has exactly one durable verdict and one receipt.
 *
 * This module holds the parts that are not routing: binding and revision
 * checks, authorization of every artifact reference against the store that
 * owns it, the draft and submission transitions, the receipt, and the
 * resume projection. It never reads or stores media, and nothing it hands
 * to a log line carries learner text, a reference id or a digest.
 *
 * Saving a draft never scores and never moves mastery: the functions here
 * return records and receipts, and no caller passes them to a scorer.
 *
 * CR-A:
 *   - a banked domain step that is not a task-support step (ATL-MAP,
 *     SAGE-COMP, SAGE-WRI, PIXEL-CODE, CHR-SEQ, …) holds a plain `draft` —
 *     the learner's partial `domainResponse.value` — under the same
 *     authorization, cursor, binding, revision and size rules, and restores
 *     it from the same resume field (`taskSupport.drafts[stepId]`);
 *   - every answer verdict carries a receipt, with or without saved work
 *     (`submittedWorkReceipt` takes a null commit);
 *   - a receipt names the help the runtime recorded for the step
 *     (`assistance`) and how the work was given (`inputMode`).
 */
import { createHash } from "node:crypto";
import { and, eq, inArray } from "drizzle-orm";
import {
  homeworkArtifacts,
  homeworkAssignmentVersions,
  homeworkAssignments,
  lessonShellEvents,
  scratchPadActivityLinks,
  scratchPadArtifacts,
  scratchPadRecognitionResults,
  scratchPadSessions,
} from "@aivo/db";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  LEARNER_WORK_RESPONSE_MODES,
  adaptiveLedgerOf,
  canonicalLearnerWorkResponse,
  canonicalLearnerWorkStimulus,
  classifyLearnerWork,
  evidenceBindingOf,
  learnerWorkArtifactRefs,
  learnerWorkAssistance,
  learnerWorkEvidenceOutcome,
  learnerWorkReceiptSchema,
  learnerWorkShape,
  projectStepForClient,
  rootItemId,
  stableStringify,
  unconfirmedLearnerWork,
  verdictClientEventId,
  type LearnerWork,
  type LearnerWorkArtifactRef,
  type LearnerWorkAssistance,
  type LearnerWorkBinding,
  type LearnerWorkConfirmation,
  type LearnerWorkDisposition,
  type LearnerWorkLink,
  type LearnerWorkReceipt,
  type LearnerWorkResponseMode,
  type LearnerWorkStatus,
  type LearnerWorkSubmission,
  type LearnerWorkVerdictFacts,
  type LessonShellState,
  type Step,
  type TaskDraftRecord,
} from "@aivo/lesson-shell";
import { ATTEMPT_EVENT_TYPE } from "../lib/lesson-shell-answer-persistence.js";
import { loadDomainItem } from "./domain-item-bank.js";
import type { SpeechEvalClient, SpeechLookup } from "./speech-response.js";
import { taskLedgerOf, taskSchemaOf } from "./task-support/runtime.js";
import { isWholeLearnerAnySchema, verifyWholeLearnerItemApproval } from "./whole-learner-approval.js";

const sha = (text: string): string => `sha256:${createHash("sha256").update(text).digest("hex")}`;

/** The learner, session and step a piece of work belongs to. */
export interface LearnerWorkContext {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  step: Step;
  planVersion: number;
  /**
   * CR-A: the help the session state's own ledgers hold for this step when
   * it is the current step (hint rungs, attempts answered with feedback,
   * the exposure ledger, served task supports). Stamped on a `draft` or
   * `conflict` receipt. Absent when those ledgers hold nothing: a draft
   * save does not consult the explainer or co-learning records, so it never
   * claims `none`.
   */
  savedAssistance?: LearnerWorkAssistance;
}

/** A typed refusal: nothing was saved. */
export interface LearnerWorkRefusal {
  status: 403 | 409 | 503;
  body: Record<string, unknown>;
}

export function learnerWorkContext(input: { sessionId: string; tenantId: string; learnerId: string; step: Step; state: LessonShellState }): LearnerWorkContext {
  const recorded = recordedStepAssistance(input.state, input.step, {});
  return {
    sessionId: input.sessionId,
    tenantId: input.tenantId,
    learnerId: input.learnerId,
    step: input.step,
    planVersion: adaptiveLedgerOf(input.state).planVersion,
    ...(recorded !== undefined ? { savedAssistance: recorded } : {}),
  };
}

/**
 * CR-A: the help recorded for `step` while it is the CURRENT step of
 * `state`, as one receipt value. It reads the runtime's own ledgers (the
 * step's hint rung and attempt count, the exposure ledger, the task-support
 * assistance records) plus what the caller established for this attempt
 * (the practice classification, a solve-together verdict, an adult
 * observation record, the request's input mode). Undefined = not known.
 */
export function stepAssistance(
  state: LessonShellState,
  step: Step,
  attempt: { hintsUsed?: number; practiceReason?: string | null; solveTogether?: boolean; adultObservation?: boolean; inputMode?: string | null },
): LearnerWorkAssistance | undefined {
  // Read tolerantly: this decorates receipts on read paths too, and a
  // stored state with a partial ledger must still be served.
  const onCursor = state.applied?.[step.id] === undefined;
  const exposedIds = adaptiveLedgerOf(state).exposedItemIds;
  const exposed = Array.isArray(exposedIds) ? exposedIds : [];
  const supports = taskLedgerOf(state).assistance?.[step.id];
  return learnerWorkAssistance({
    hintsUsed: Math.max(onCursor ? Number(state.hintLevel) || 0 : 0, attempt.hintsUsed ?? 0),
    priorAttempts: onCursor ? Number(state.attempts) || 0 : 0,
    answerExposed: exposed.includes(step.id) || exposed.includes(rootItemId(step.id)),
    solveTogether: attempt.solveTogether,
    practiceReason: attempt.practiceReason ?? null,
    supportKinds: (Array.isArray(supports) ? supports : []).map((record) => record.kind),
    adultObservation: attempt.adultObservation,
    inputMode: attempt.inputMode ?? null,
  });
}

/**
 * CR-A: `stepAssistance` for a caller that has NOT run the practice
 * classification (a draft save, a resume read, an attempt that left the
 * shell state as it was). It reports the help the state's ledgers show and
 * is undefined when they show none: without the explainer and co-learning
 * records, "no help" would be a guess.
 */
export function recordedStepAssistance(
  state: LessonShellState,
  step: Step,
  attempt: { hintsUsed?: number; inputMode?: string | null },
): LearnerWorkAssistance | undefined {
  const recorded = stepAssistance(state, step, attempt);
  return recorded === "none" ? undefined : recorded;
}

const receiptInputMode = (mode: string | null | undefined): { inputMode?: LearnerWorkResponseMode } =>
  typeof mode === "string" && (LEARNER_WORK_RESPONSE_MODES as readonly string[]).includes(mode) ? { inputMode: mode as LearnerWorkResponseMode } : {};

/** `sha256:<hex>` of the response, and of the stimulus apart from it. */
export function learnerWorkDigests(work: LearnerWork): { workDigest: string; stimulusDigest: string | null } {
  const stimulus = canonicalLearnerWorkStimulus(work);
  return { workDigest: sha(canonicalLearnerWorkResponse(work)), stimulusDigest: stimulus === null ? null : sha(stimulus) };
}

/**
 * The digests an attempt's stored response names, so the attempt key is
 * bound to the work: a retry digests identically and a reuse of the key
 * with other work is refused like any other changed input. Digests only.
 */
export function learnerWorkAttemptRef(work: LearnerWork): { contractVersion: typeof LEARNER_WORK_CONTRACT_VERSION; workDigest: string; stimulusDigest: string | null } {
  return { contractVersion: LEARNER_WORK_CONTRACT_VERSION, ...learnerWorkDigests(work) };
}

/**
 * The served step's own identity, in its stored form. This is the item
 * version of a step that has no banked item: a record saved against one
 * digest is not silently applied to a step that now reads differently.
 */
export function servedStepDigest(step: Step): string {
  return sha(stableStringify(JSON.parse(JSON.stringify(step))));
}

const itemRefOf = (step: Step): { itemKey: string; version: number } | null => step.domainTask?.itemRef ?? null;

function currentBinding(ctx: Pick<LearnerWorkContext, "step" | "planVersion">): { itemKey: string | null; itemVersion: number | null; planVersion: number } {
  const ref = itemRefOf(ctx.step);
  return { itemKey: ref?.itemKey ?? null, itemVersion: ref?.version ?? null, planVersion: ctx.planVersion };
}

/** Was this record saved against the item version and plan that are served now? */
function boundToCurrent(ctx: LearnerWorkContext, record: Pick<TaskDraftRecord, "itemKey" | "itemVersion" | "planVersion" | "stepDigest">): boolean {
  const now = currentBinding(ctx);
  if ((record.itemKey ?? null) !== now.itemKey || (record.itemVersion ?? null) !== now.itemVersion || record.planVersion !== now.planVersion) return false;
  // A banked item has a real version. A step without one is identified by
  // the digest of the step as it was served when the record was saved.
  return now.itemKey !== null || record.stepDigest === undefined || record.stepDigest === servedStepDigest(ctx.step);
}

/**
 * A request's binding against the step as it is served now. A binding for
 * another item, another item version or a superseded plan is refused, so
 * late work never lands on current work.
 */
export function checkLearnerWorkBinding(ctx: LearnerWorkContext, binding: LearnerWorkBinding): LearnerWorkRefusal | null {
  const now = currentBinding(ctx);
  if ((binding.itemKey ?? null) === now.itemKey && (binding.itemVersion ?? null) === now.itemVersion && binding.planVersion === now.planVersion) return null;
  return { status: 409, body: { error: "stale_task_binding", retryable: false, current: now } };
}

/**
 * Steps the work envelope is not accepted on. A whole-learner step screens
 * the learner's own words through its safety route before anything is
 * stored; free text saved beside that path would skip the screen.
 */
export function learnerWorkStepGate(step: Step): LearnerWorkRefusal | null {
  if (isWholeLearnerAnySchema(step.domainTask?.schema)) {
    return { status: 409, body: { error: "work_not_available_for_step", retryable: false, stepId: step.id } };
  }
  return null;
}

/* ------------------------ Artifact authorization ------------------------- */

const notAuthorized = (where: string): LearnerWorkRefusal => ({
  status: 403,
  // One answer for "no such artifact" and "another learner's artifact".
  body: { error: "work_artifact_not_authorized", retryable: false, where },
});
const mismatch = (error: string, where: string): LearnerWorkRefusal => ({ status: 409, body: { error, retryable: false, where } });

async function verifyInkRef(tx: any, ctx: LearnerWorkContext, where: string, ref: Extract<LearnerWorkArtifactRef, { kind: "ink" }>, confirmed: boolean): Promise<LearnerWorkRefusal | null> {
  const [pad] = await tx
    .select({ id: scratchPadSessions.id, tenantId: scratchPadSessions.tenantId, learnerId: scratchPadSessions.learnerId, deletedAt: scratchPadSessions.deletedAt })
    .from(scratchPadSessions)
    .where(eq(scratchPadSessions.id, ref.scratchPadSessionId))
    .limit(1);
  if (!pad || pad.deletedAt || pad.tenantId !== ctx.tenantId || pad.learnerId !== ctx.learnerId) return notAuthorized(where);
  const [artifact] = await tx
    .select({ id: scratchPadArtifacts.id, artifactRevision: scratchPadArtifacts.artifactRevision })
    .from(scratchPadArtifacts)
    .where(and(eq(scratchPadArtifacts.id, ref.artifactId), eq(scratchPadArtifacts.sessionId, pad.id)))
    .limit(1);
  if (!artifact) return notAuthorized(where);
  if (artifact.artifactRevision !== ref.artifactRevision) return mismatch("work_artifact_revision_mismatch", where);
  const links: Array<{ lessonSessionId: string }> = await tx
    .select({ lessonSessionId: scratchPadActivityLinks.lessonSessionId })
    .from(scratchPadActivityLinks)
    .where(eq(scratchPadActivityLinks.sessionId, pad.id));
  const boundSessions = links.map((link) => link.lessonSessionId).filter((id) => id.length > 0);
  if (boundSessions.length > 0 && !boundSessions.includes(ctx.sessionId)) return mismatch("work_artifact_session_mismatch", where);
  if (ref.recognitionId) {
    const [recognition] = await tx
      .select({
        artifactRevision: scratchPadRecognitionResults.artifactRevision,
        lessonSessionId: scratchPadRecognitionResults.lessonSessionId,
        lessonStepId: scratchPadRecognitionResults.lessonStepId,
        learnerConfirmed: scratchPadRecognitionResults.learnerConfirmed,
        adultConfirmed: scratchPadRecognitionResults.adultConfirmed,
      })
      .from(scratchPadRecognitionResults)
      .where(and(eq(scratchPadRecognitionResults.id, ref.recognitionId), eq(scratchPadRecognitionResults.sessionId, pad.id)))
      .limit(1);
    if (!recognition) return notAuthorized(where);
    if (recognition.artifactRevision !== ref.artifactRevision) return mismatch("work_artifact_revision_mismatch", where);
    if (recognition.lessonSessionId && recognition.lessonSessionId !== ctx.sessionId) return mismatch("work_artifact_session_mismatch", where);
    if (recognition.lessonStepId && recognition.lessonStepId !== ctx.step.id) return mismatch("work_artifact_step_mismatch", where);
    // The scratch pad keeps its own record of who confirmed a recognition.
    // An envelope may not call it confirmed while that record says nobody did.
    if (confirmed && !recognition.learnerConfirmed && !recognition.adultConfirmed) return mismatch("work_interpretation_unconfirmed", where);
  }
  return null;
}

async function verifyVoiceRef(client: SpeechEvalClient, ctx: LearnerWorkContext, where: string, ref: Extract<LearnerWorkArtifactRef, { kind: "voice" }>): Promise<LearnerWorkRefusal | null> {
  let lookup: SpeechLookup;
  try {
    lookup = await client.getAttempt({ attemptId: ref.attemptId, tenantId: ctx.tenantId });
  } catch {
    lookup = { ok: false, code: "speech_eval_unavailable" };
  }
  if (!lookup.ok) {
    if (lookup.code === "attempt_not_found") return notAuthorized(where);
    // Not verified is not authorized: nothing is saved, and the client keeps its copy and retries.
    return { status: 503, body: { error: "work_artifact_verification_unavailable", retryable: true, where } };
  }
  const attempt = lookup.attempt;
  if (attempt.attemptId !== ref.attemptId || attempt.binding.learnerId !== ctx.learnerId) return notAuthorized(where);
  if (attempt.binding.sessionId !== ctx.sessionId) return mismatch("work_artifact_session_mismatch", where);
  if (attempt.binding.stepId !== ctx.step.id) return mismatch("work_artifact_step_mismatch", where);
  if (attempt.receipt.digest !== ref.digest) return mismatch("work_artifact_digest_mismatch", where);
  return null;
}

async function verifyPhotoRef(tx: any, ctx: LearnerWorkContext, where: string, ref: Extract<LearnerWorkArtifactRef, { kind: "photo" }>): Promise<LearnerWorkRefusal | null> {
  // Only the owner column is read. The stored page itself is never loaded here.
  const [artifact] = await tx
    .select({ id: homeworkArtifacts.id, learnerId: homeworkArtifacts.learnerId })
    .from(homeworkArtifacts)
    .where(eq(homeworkArtifacts.id, ref.artifactId))
    .limit(1);
  if (!artifact || artifact.learnerId !== ctx.learnerId) return notAuthorized(where);
  if (ref.assignmentId) {
    const [assignment] = await tx
      .select({ id: homeworkAssignments.id, learnerId: homeworkAssignments.learnerId, artifactId: homeworkAssignments.artifactId })
      .from(homeworkAssignments)
      .where(eq(homeworkAssignments.id, ref.assignmentId))
      .limit(1);
    if (!assignment || assignment.learnerId !== ctx.learnerId) return notAuthorized(where);
    if (ref.assignmentVersion !== undefined) {
      const [version] = await tx
        .select({ artifactId: homeworkAssignmentVersions.artifactId })
        .from(homeworkAssignmentVersions)
        .where(and(eq(homeworkAssignmentVersions.assignmentId, assignment.id), eq(homeworkAssignmentVersions.version, ref.assignmentVersion)))
        .limit(1);
      if (!version || version.artifactId !== artifact.id) return mismatch("work_artifact_version_mismatch", where);
    } else if (assignment.artifactId !== artifact.id) {
      return mismatch("work_artifact_version_mismatch", where);
    }
  } else if (ref.assignmentVersion !== undefined) {
    return mismatch("work_artifact_version_mismatch", where);
  }
  return null;
}

const refKey = (ref: LearnerWorkArtifactRef, confirmed: boolean): string => stableStringify({ ref, confirmed });

function interpretationStatusAt(work: LearnerWork, where: string): boolean {
  if (where === "stimulus") return work.stimulus?.interpretation.status === "confirmed";
  const part = work.parts.find((p) => p.id === where);
  return part?.kind === "artifact" && part.interpretation.status === "confirmed";
}

/**
 * Authorize every artifact reference in the envelope against the store that
 * owns it: the artifact exists, belongs to THIS learner (and tenant, where
 * the store records one), and is bound to this session and step where the
 * store records a binding. A reference that was authorized when the stored
 * record was saved is not looked up again. The first refusal wins and
 * nothing is saved; a refusal never says whether another learner's artifact
 * exists.
 */
export async function authorizeLearnerWorkArtifacts(
  tx: any,
  ctx: LearnerWorkContext,
  work: LearnerWork,
  options: { speechClient: SpeechEvalClient; stored?: LearnerWork | null },
): Promise<LearnerWorkRefusal | null> {
  const already = new Set(
    options.stored ? learnerWorkArtifactRefs(options.stored).map(({ where, ref }) => refKey(ref, interpretationStatusAt(options.stored!, where))) : [],
  );
  for (const { where, ref } of learnerWorkArtifactRefs(work)) {
    const confirmed = interpretationStatusAt(work, where);
    if (already.has(refKey(ref, confirmed))) continue;
    const refusal =
      ref.kind === "ink"
        ? await verifyInkRef(tx, ctx, where, ref, confirmed)
        : ref.kind === "voice"
          ? await verifyVoiceRef(options.speechClient, ctx, where, ref)
          : await verifyPhotoRef(tx, ctx, where, ref);
    if (refusal) return refusal;
  }
  return null;
}

/* -------------------------------- Receipts ------------------------------- */

const linkOf = (record: Pick<TaskDraftRecord, "submission"> | null | undefined): LearnerWorkLink | null =>
  record?.submission ? { attemptKey: record.submission.attemptKey, revision: record.submission.revision, workDigest: record.submission.workDigest } : null;

function stimulusOf(record: Pick<TaskDraftRecord, "work" | "stimulusDigest"> | null | undefined): LearnerWorkReceipt["stimulus"] {
  const stimulus = record?.work?.stimulus;
  if (!stimulus || !record?.stimulusDigest) return null;
  return { revision: stimulus.revision, digest: record.stimulusDigest, confirmed: stimulus.interpretation.status === "confirmed" };
}

/** The receipt of a saved record that is not (or not yet) a submission. */
export function savedWorkReceipt(
  ctx: Pick<LearnerWorkContext, "sessionId" | "step" | "savedAssistance">,
  record: TaskDraftRecord,
  status: Extract<LearnerWorkStatus, "draft" | "conflict">,
  reasonCode: string | null,
): LearnerWorkReceipt {
  return {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status,
    lessonSessionId: ctx.sessionId,
    stepId: ctx.step.id,
    binding: { itemKey: record.itemKey ?? null, itemVersion: record.itemVersion ?? null, planVersion: record.planVersion },
    revision: record.revision,
    workDigest: record.workDigest ?? null,
    stimulus: stimulusOf(record),
    attemptKey: null,
    revisedFrom: linkOf(record),
    countsTowardMastery: false,
    reasonCode,
    recordedAt: record.savedAt,
    ...(ctx.savedAssistance ? { assistance: ctx.savedAssistance } : {}),
    ...receiptInputMode(record.work?.responseMode),
  };
}

/** The receipt a refused writer gets when there is no stored record to describe. */
function emptyConflictReceipt(ctx: LearnerWorkContext, reasonCode: string, now: Date): LearnerWorkReceipt {
  return {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status: "conflict",
    lessonSessionId: ctx.sessionId,
    stepId: ctx.step.id,
    binding: currentBinding(ctx),
    revision: 0,
    workDigest: null,
    stimulus: null,
    attemptKey: null,
    revisedFrom: null,
    countsTowardMastery: false,
    reasonCode,
    recordedAt: now.toISOString(),
    ...(ctx.savedAssistance ? { assistance: ctx.savedAssistance } : {}),
  };
}

const conflictReceipt = (ctx: LearnerWorkContext, stored: TaskDraftRecord | undefined, reasonCode: string, now: Date): LearnerWorkReceipt =>
  stored ? savedWorkReceipt(ctx, stored, "conflict", reasonCode) : emptyConflictReceipt(ctx, reasonCode, now);

/* --------------------------------- Drafts -------------------------------- */

/**
 * What the draft of a step may hold:
 *   - `task_support`: a NOVA-WP / LANG-SENT / LANG-TENSE workspace (`draft`
 *     is its partial response, checked against the workspace shape);
 *   - `banked_domain` (CR-A): any other banked domain step. `draft` is the
 *     learner's partial `domainResponse.value` for the step's schema (an
 *     ATL-MAP itinerary, SAGE-COMP answers, SAGE-WRI text, a PIXEL-CODE
 *     program, …), kept as sent; `work` may ride beside it;
 *   - `work_only`: a step with no banked item. It holds `work` and an empty
 *     `draft`;
 *   - `none`: a whole-learner step. Its free text is screened by the safety
 *     route at submission and is never stored beside that path.
 */
export type LearnerDraftSurface = "task_support" | "banked_domain" | "work_only" | "none";

export function learnerDraftSurfaceOf(step: Step): LearnerDraftSurface {
  if (isWholeLearnerAnySchema(step.domainTask?.schema)) return "none";
  if (taskSchemaOf(step)) return "task_support";
  return step.domainTask?.itemRef ? "banked_domain" : "work_only";
}

const MAP_SCHEMA = "ATL-MAP@v1";

function routeNodeIds(payload: unknown): string[] | null {
  const nodes = payload && typeof payload === "object" && !Array.isArray(payload) ? (payload as { routeNodes?: unknown }).routeNodes : null;
  if (!Array.isArray(nodes) || nodes.length === 0) return null;
  const ids = nodes.map((node) => (node && typeof node === "object" ? (node as { id?: unknown }).id : null));
  return ids.every((id): id is string => typeof id === "string") ? ids : null;
}

const sameOrder = (a: readonly unknown[], b: readonly string[]): boolean => a.length === b.length && a.every((value, i) => value === b[i]);

/** Every non-empty array a draft holds, at any depth. */
function arraysIn(value: unknown, out: unknown[][] = []): unknown[][] {
  if (Array.isArray(value)) {
    if (value.length > 0) out.push(value);
    for (const entry of value) arraysIn(entry, out);
  } else if (value && typeof value === "object") {
    for (const entry of Object.values(value)) arraysIn(entry, out);
  }
  return out;
}

/**
 * CR-A: checks on a banked domain step's plain draft, before it is stored.
 *
 * The server adds nothing to a draft and returns it exactly as saved, so a
 * draft holds only what a client sent. One thing a client can send that is
 * NOT the learner's work is the task's own starting state. For ATL-MAP that
 * matters: the served `routeNodes` list is the starter itinerary, and for
 * the starter bank item it is in the keyed order. A draft whose itinerary is
 * that full served list, in that order, cannot be told apart from an
 * untouched starter, so it is refused (409 `draft_is_served_starter`) and
 * the stored draft is left as it was — unless the same save carries the
 * learner's own placements or selections in `work`, which is the learner
 * assembling the route. The comparison is with the SERVED list only, never
 * with the key, so a refusal says nothing the payload did not already say.
 */
export async function checkBankedDomainDraft(
  tx: any,
  step: Step,
  draft: Record<string, unknown>,
  work: LearnerWork | undefined,
): Promise<LearnerWorkRefusal | null> {
  if (step.domainTask?.schema !== MAP_SCHEMA) return null;
  if (work?.parts.some((part) => part.kind === "placement" || part.kind === "selection")) return null;
  // Whatever the field is called and however it is nested: an itinerary is
  // a list of ids, or of nodes that carry one.
  const itineraries = arraysIn(draft).map((list) => list.map((entry) => (entry && typeof entry === "object" ? (entry as { id?: unknown }).id : entry)));
  if (itineraries.length === 0) return null;
  // The starter a client was served: the approved bank row's payload, or the
  // payload stored on the step when the row is not served.
  const served: string[][] = [];
  const stored = routeNodeIds(step.domainTask.payload);
  if (stored) served.push(stored);
  const ref = itemRefOf(step);
  if (ref) {
    const item = await loadDomainItem(tx, ref.itemKey, ref.version);
    const banked = item?.status === "approved" && verifyWholeLearnerItemApproval(item).ok ? routeNodeIds(item.payload) : null;
    if (banked) served.push(banked);
  }
  if (!itineraries.some((itinerary) => served.some((starter) => sameOrder(itinerary, starter)))) return null;
  return { status: 409, body: { error: "draft_is_served_starter", retryable: false, stepId: step.id } };
}

/**
 * Is this request exactly what is stored? A client that sends no `work`
 * (the contract before learner-work/v1) is compared on its workspace state
 * alone: its save kept whatever work was stored, so its retry is a replay.
 */
const sameSaved = (stored: TaskDraftRecord, draft: Record<string, unknown>, work: LearnerWork | undefined): boolean =>
  stableStringify(stored.draft) === stableStringify(draft) && (work === undefined || stableStringify(stored.work ?? null) === stableStringify(work));

/** The stimulus only moves forward, and a confirmed revision is not rewritten in place. */
function checkStimulus(ctx: LearnerWorkContext, stored: TaskDraftRecord | undefined, work: LearnerWork, now: Date): LearnerWorkRefusal | null {
  const before = stored?.work?.stimulus ?? null;
  const next = work.stimulus;
  if (!before || !next) return null;
  const refuse = (error: string): LearnerWorkRefusal => ({
    status: 409,
    body: { error, retryable: false, current: { stimulusRevision: before.revision }, receipt: conflictReceipt(ctx, stored, error, now) },
  });
  if (next.revision < before.revision) return refuse("stale_work_stimulus");
  if (next.revision === before.revision && before.interpretation.status === "confirmed" && stableStringify(before) !== stableStringify(next)) {
    return refuse("work_stimulus_revision_reused");
  }
  return null;
}

/** Stamp who confirmed what. A confirmation survives a save only while its text and reference are unchanged. */
function confirmationsFor(work: LearnerWork, stored: TaskDraftRecord | undefined, by: "learner" | "adult", now: Date): Record<string, LearnerWorkConfirmation> {
  const out: Record<string, LearnerWorkConfirmation> = {};
  const stamp = (where: string, value: unknown) => {
    const digest = sha(stableStringify(value));
    const kept = stored?.confirmations?.[where];
    out[where] = kept && kept.digest === digest ? kept : { by, at: now.toISOString(), digest };
  };
  for (const part of work.parts) {
    if (part.kind === "artifact" && part.interpretation.status === "confirmed") stamp(part.id, { ref: part.ref, text: part.interpretation.text });
  }
  if (work.stimulus?.interpretation.status === "confirmed") stamp("stimulus", work.stimulus);
  return out;
}

function recordFor(
  ctx: LearnerWorkContext,
  stored: TaskDraftRecord | undefined,
  input: { revision: number; stage: TaskDraftRecord["stage"]; draft: Record<string, unknown>; work: LearnerWork | undefined; confirmedBy: "learner" | "adult"; now: Date },
): TaskDraftRecord {
  const binding = currentBinding(ctx);
  return {
    itemKey: binding.itemKey,
    itemVersion: binding.itemVersion,
    planVersion: binding.planVersion,
    revision: input.revision,
    stage: input.stage,
    draft: input.draft,
    savedAt: input.now.toISOString(),
    stepDigest: servedStepDigest(ctx.step),
    ...(input.work
      ? { work: input.work, ...learnerWorkDigests(input.work), confirmations: confirmationsFor(input.work, stored, input.confirmedBy, input.now) }
      : {}),
    ...(stored?.submission ? { submission: stored.submission } : {}),
  };
}

export interface DraftSaveResult {
  status: 200 | 403 | 409 | 503;
  body: Record<string, unknown>;
  /** The record to write; absent on a replay or a refusal. */
  record?: TaskDraftRecord;
}

/**
 * One draft save, decided against the stored record under the session lock.
 * The caller has already checked the cursor, the binding and (for a
 * task-support step) the workspace shape. Outcomes:
 *   - the base revision is the stored one: the next revision is written;
 *   - the base is one behind and the content is exactly what is stored: a
 *     retried save, answered as a replay and never written twice;
 *   - anything else: 409 `draft_conflict` with the stored record. The
 *     stored work is never overwritten by a stale writer.
 * A save from a client that sends no `work` keeps the work another client
 * saved. Nothing here scores, and the returned receipt is always `draft`
 * (or `conflict`), which never counts toward mastery.
 */
export async function saveLearnerWorkDraft(
  tx: any,
  ctx: LearnerWorkContext,
  input: {
    stored: TaskDraftRecord | undefined;
    baseRevision: number;
    stage: TaskDraftRecord["stage"];
    draft: Record<string, unknown>;
    work: LearnerWork | undefined;
    confirmedBy: "learner" | "adult";
    speechClient: SpeechEvalClient;
    now: Date;
  },
): Promise<DraftSaveResult> {
  const { stored } = input;
  const currentRevision = stored?.revision ?? 0;
  if (input.baseRevision !== currentRevision) {
    if (stored && stored.revision === input.baseRevision + 1 && sameSaved(stored, input.draft, input.work)) {
      return { status: 200, body: { saved: true, replayed: true, revision: stored.revision, savedAt: stored.savedAt, receipt: savedWorkReceipt(ctx, stored, "draft", null) } };
    }
    const reason = input.baseRevision < currentRevision ? "newer_revision_saved" : "unknown_base_revision";
    return { status: 409, body: { error: "draft_conflict", retryable: false, current: stored ?? null, receipt: conflictReceipt(ctx, stored, reason, input.now) } };
  }
  const work = input.work ?? stored?.work;
  if (input.work) {
    const stale = checkStimulus(ctx, stored, input.work, input.now);
    if (stale) return { status: 409, body: stale.body };
    const refusal = await authorizeLearnerWorkArtifacts(tx, ctx, input.work, { speechClient: input.speechClient, stored: stored?.work ?? null });
    if (refusal) return { status: refusal.status as DraftSaveResult["status"], body: refusal.body };
  }
  const record = recordFor(ctx, stored, { revision: currentRevision + 1, stage: input.stage, draft: input.draft, work, confirmedBy: input.confirmedBy, now: input.now });
  return {
    status: 200,
    body: { saved: true, replayed: false, revision: record.revision, savedAt: record.savedAt, receipt: savedWorkReceipt(ctx, record, "draft", null) },
    record,
  };
}

/* ------------------------------ Submissions ------------------------------ */

/** What the attempt row keeps about the work it submitted. */
export interface AttemptWork {
  contractVersion: typeof LEARNER_WORK_CONTRACT_VERSION;
  revision: number;
  workDigest: string | null;
  stimulusDigest: string | null;
  binding: { itemKey: string | null; itemVersion: number | null; planVersion: number };
  disposition: LearnerWorkDisposition;
  /** The earlier submission on this step that this work revises. */
  revisedFrom: LearnerWorkLink | null;
  /** The submitted envelope. Absent when the attempt carried none (an older client). */
  value?: LearnerWork;
}

/** A submission resolved inside the answer transaction, ready to commit with the verdict. */
export interface WorkCommit {
  /** The step's record as it is after this submission (latest work + submission link). */
  record: TaskDraftRecord;
  attemptWork: AttemptWork;
}

/**
 * Resolve the work one answer attempt submits, under the session lock and
 * before anything is scored. Returns null when the attempt has no work and
 * the step has no saved record (the unchanged path). A refusal aborts the
 * attempt: nothing is saved and the stored draft is untouched.
 *
 * The submitted work becomes the step's latest saved revision in the same
 * transaction as the verdict, and the record links to the attempt. The
 * attempt row links back to the submission it revises, so original and
 * revised work stay connected by attempt key, revision and digest.
 */
export async function resolveWorkSubmission(
  tx: any,
  ctx: LearnerWorkContext,
  input: {
    stored: TaskDraftRecord | undefined;
    submission: LearnerWorkSubmission | undefined;
    attemptKey: string;
    /** May this step be passed without an assessment? (ungraded, or a task step answered without a response) */
    skipAvailable: boolean;
    confirmedBy: "learner" | "adult";
    speechClient: SpeechEvalClient;
    now: Date;
  },
): Promise<WorkCommit | LearnerWorkRefusal | null> {
  const { stored, submission } = input;
  const at = input.now.toISOString();
  const revisedFrom = linkOf(stored);
  if (!submission) {
    if (!stored) return null;
    const record: TaskDraftRecord = { ...stored, submission: { attemptKey: input.attemptKey, revision: stored.revision, workDigest: stored.workDigest ?? null, at } };
    return {
      record,
      attemptWork: {
        contractVersion: LEARNER_WORK_CONTRACT_VERSION,
        revision: stored.revision,
        workDigest: stored.workDigest ?? null,
        stimulusDigest: stored.stimulusDigest ?? null,
        binding: currentBinding(ctx),
        disposition: "response",
        revisedFrom,
      },
    };
  }
  const gate = learnerWorkStepGate(ctx.step);
  if (gate) return gate;
  const stale = checkLearnerWorkBinding(ctx, submission.binding);
  if (stale) return stale;
  const currentRevision = stored?.revision ?? 0;
  if (submission.baseRevision !== currentRevision) {
    const reason = submission.baseRevision < currentRevision ? "newer_revision_saved" : "unknown_base_revision";
    return { status: 409, body: { error: "draft_conflict", retryable: false, stepId: ctx.step.id, current: stored ?? null, receipt: conflictReceipt(ctx, stored, reason, input.now) } };
  }
  const work = submission.value;
  if (work.disposition === "response") {
    const open = unconfirmedLearnerWork(work);
    if (open.length > 0) return { status: 409, body: { error: "work_interpretation_unconfirmed", retryable: false, stepId: ctx.step.id, where: open } };
  }
  if (work.disposition === "skipped" && !input.skipAvailable) {
    return { status: 409, body: { error: "work_skip_not_available", retryable: false, stepId: ctx.step.id } };
  }
  const staleStimulus = checkStimulus(ctx, stored, work, input.now);
  if (staleStimulus) return staleStimulus;
  const refusal = await authorizeLearnerWorkArtifacts(tx, ctx, work, { speechClient: input.speechClient, stored: stored?.work ?? null });
  if (refusal) return refusal;

  // Submitting exactly the saved work does not mint a revision, unless the
  // record was saved against another plan or item version: then the work is
  // saved again, bound to what is served now.
  const unchanged = stored !== undefined && stableStringify(stored.work ?? null) === stableStringify(work) && boundToCurrent(ctx, stored);
  const saved = unchanged
    ? stored
    : recordFor(ctx, stored, { revision: currentRevision + 1, stage: stored?.stage ?? null, draft: stored?.draft ?? {}, work, confirmedBy: input.confirmedBy, now: input.now });
  const digests = learnerWorkDigests(work);
  const record: TaskDraftRecord = { ...saved, submission: { attemptKey: input.attemptKey, revision: saved.revision, workDigest: digests.workDigest, at } };
  return {
    record,
    attemptWork: {
      contractVersion: LEARNER_WORK_CONTRACT_VERSION,
      revision: saved.revision,
      workDigest: digests.workDigest,
      stimulusDigest: digests.stimulusDigest,
      binding: currentBinding(ctx),
      disposition: work.disposition,
      revisedFrom,
      value: work,
    },
  };
}

export const isLearnerWorkRefusal = (value: WorkCommit | LearnerWorkRefusal | null): value is LearnerWorkRefusal =>
  value !== null && "status" in value && "body" in value;

/** The verdict facts a receipt is built from, plus how the response was given. */
export type WorkReceiptFacts = Omit<LearnerWorkVerdictFacts, "disposition"> & {
  inputMode?: string | null;
  /** Set when the verdict, not the submitted work, decides what the attempt was (a repair request is never a pass). */
  disposition?: LearnerWorkDisposition;
  /**
   * C17: the scorer that read this response against the step's rubric, when
   * the caller knows (an evidence form's definition scorer, or null when it
   * was not read). Undefined: the step's own approved scorer, if it has one.
   */
  evidenceScorer?: string | null;
};

/** Evidence outcomes that are a scored claim: only these name a scorer on the receipt. */
const SCORED_EVIDENCE_OUTCOMES: ReadonlySet<string> = new Set(["accepted_attempt", "supported_success", "independent_demonstration"]);

/**
 * The receipt snapshotted on the verdict row of a committed attempt. The
 * status comes from the server's own verdict facts through the shared
 * classifier; nothing a client sent can raise it.
 *
 * CR-A: `commit` is null for an attempt that had no saved or submitted
 * work. It still gets a receipt (revision 0, no digest), so every answer
 * verdict says what it is. A `skipReason` in the facts makes the receipt
 * `skipped` whatever the work's own disposition says: the explicit unscored
 * alternative passed the step.
 *
 * C17: on a step that carries a generated activity, a studio task or an
 * evidence form the receipt also says what the submission was read against
 * (`evidence`: the served content version, the rubric, the scorer and the
 * response method) and what it is as evidence. That block is derived from
 * the same classified status; it cannot raise it.
 */
export function submittedWorkReceipt(
  ctx: Pick<LearnerWorkContext, "sessionId" | "step" | "planVersion">,
  commit: WorkCommit | null,
  attemptKey: string,
  facts: WorkReceiptFacts,
  now: Date,
): LearnerWorkReceipt {
  const { inputMode, disposition, evidenceScorer, ...verdictFacts } = facts;
  const verdict = classifyLearnerWork({
    ...verdictFacts,
    disposition: disposition ?? (facts.skipReason ? "skipped" : commit?.attemptWork.disposition ?? "response"),
  });
  const binding = evidenceBindingOf(ctx.step, { inputMode, formScorer: evidenceScorer ?? null });
  const outcome = learnerWorkEvidenceOutcome(verdict);
  const scorer = binding && SCORED_EVIDENCE_OUTCOMES.has(outcome) ? (evidenceScorer === undefined ? binding.scorer : evidenceScorer) : null;
  return {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status: verdict.status,
    lessonSessionId: ctx.sessionId,
    stepId: ctx.step.id,
    binding: commit?.attemptWork.binding ?? currentBinding(ctx),
    revision: commit?.attemptWork.revision ?? 0,
    workDigest: commit?.attemptWork.workDigest ?? null,
    stimulus: stimulusOf(commit?.record),
    attemptKey,
    revisedFrom: commit?.attemptWork.revisedFrom ?? null,
    countsTowardMastery: verdict.countsTowardMastery,
    reasonCode: verdict.reasonCode,
    recordedAt: now.toISOString(),
    ...(facts.assistance !== undefined ? { assistance: facts.assistance } : {}),
    ...receiptInputMode(inputMode),
    // The digest is of the step's CLIENT projection, so it names the served
    // content without being a digest of anything server-held.
    ...(binding ? { evidence: { ...binding, outcome, scorer, servedDigest: sha(stableStringify(projectStepForClient(ctx.step))) } } : {}),
  };
}

/**
 * Log fields for a save or a submission: ids, the revision, the status and
 * the envelope's shape (counts and modes). No learner text, no artifact
 * reference, no digest: a digest of a short answer can be searched.
 */
export function learnerWorkLogFields(
  ctx: Pick<LearnerWorkContext, "sessionId" | "step">,
  record: Pick<TaskDraftRecord, "revision" | "work">,
  status: LearnerWorkStatus,
): Record<string, unknown> {
  return {
    sessionId: ctx.sessionId,
    stepId: ctx.step.id,
    revision: record.revision,
    status,
    ...(record.work ? learnerWorkShape(record.work) : { partCount: 0 }),
  };
}

/* --------------------------------- Resume -------------------------------- */

const readReceipt = (value: unknown): LearnerWorkReceipt | null => {
  const parsed = learnerWorkReceiptSchema.safeParse(value);
  return parsed.success ? parsed.data : null;
};

async function verdictReceipts(db: any, sessionId: string, attemptKeys: string[]): Promise<Map<string, LearnerWorkReceipt>> {
  const out = new Map<string, LearnerWorkReceipt>();
  if (attemptKeys.length === 0) return out;
  const rows: Array<{ clientEventId: string | null; payload: unknown }> = await db
    .select({ clientEventId: lessonShellEvents.clientEventId, payload: lessonShellEvents.payload })
    .from(lessonShellEvents)
    .where(and(eq(lessonShellEvents.lessonSessionId, sessionId), inArray(lessonShellEvents.clientEventId, attemptKeys.map(verdictClientEventId))));
  for (const row of rows) {
    const receipt = readReceipt((row.payload as { verdict?: { workReceipt?: unknown } } | null)?.verdict?.workReceipt);
    if (receipt?.attemptKey) out.set(receipt.attemptKey, receipt);
  }
  return out;
}

/**
 * Receipts for the saved work of a session, by step, for a resume on any
 * device. Read from the durable rows, never re-derived:
 *   - a step whose record was submitted and not edited since: the receipt
 *     its verdict row holds;
 *   - the current step with work saved after its last submission, or never
 *     submitted: `draft` (linked to the submission it revises);
 *   - the current step whose record was saved against another item version
 *     or plan than the one served now (for a step with no banked item: a
 *     step that now reads differently): `conflict`. The record is still
 *     returned in `drafts`; a client shows it and never applies it silently.
 * A record saved before the contract existed that was never submitted
 * through it has no receipt here and restores exactly as before.
 */
export async function learnerWorkResumeReceipts(
  db: any,
  input: { sessionId: string; tenantId: string; learnerId: string; lesson: { steps: Step[] }; state: LessonShellState },
): Promise<Record<string, LearnerWorkReceipt>> {
  const drafts = taskLedgerOf(input.state).drafts;
  const stepIds = Object.keys(drafts);
  if (stepIds.length === 0) return {};
  const cursor = input.state.completedAt ? null : input.lesson.steps[input.state.stepIndex] ?? null;
  const settled = await verdictReceipts(
    db,
    input.sessionId,
    stepIds.flatMap((id) => (drafts[id]!.submission ? [drafts[id]!.submission!.attemptKey] : [])),
  );
  const out: Record<string, LearnerWorkReceipt> = {};
  for (const stepId of stepIds) {
    const record = drafts[stepId]!;
    const step = input.lesson.steps.find((s) => s.id === stepId);
    const submitted = record.submission && record.submission.revision === record.revision ? settled.get(record.submission.attemptKey) ?? null : null;
    if (cursor && step && cursor.id === stepId) {
      const ctx = learnerWorkContext({ sessionId: input.sessionId, tenantId: input.tenantId, learnerId: input.learnerId, step, state: input.state });
      if (!boundToCurrent(ctx, record)) {
        const now = currentBinding(ctx);
        const staleBinding = (record.itemKey ?? null) !== now.itemKey || (record.itemVersion ?? null) !== now.itemVersion || record.planVersion !== now.planVersion;
        out[stepId] = savedWorkReceipt(ctx, record, "conflict", staleBinding ? "stale_task_binding" : "served_step_changed");
        continue;
      }
      out[stepId] = submitted ?? savedWorkReceipt(ctx, record, "draft", null);
      continue;
    }
    if (submitted) out[stepId] = submitted;
  }
  return out;
}

/**
 * One step's work, oldest submission first, for an authorized reader: each
 * submission the attempt log holds (its receipt and the envelope that was
 * submitted) and the record as it is saved now. This is how original and
 * revised work are read side by side. It returns what the session read
 * already returns for a draft, to the same readers.
 */
export async function learnerWorkHistory(
  db: any,
  input: { sessionId: string; tenantId: string; learnerId: string; lesson: { steps: Step[] }; state: LessonShellState; stepId: string },
): Promise<{
  stepId: string;
  saved: TaskDraftRecord | null;
  receipt: LearnerWorkReceipt | null;
  submissions: Array<{ attemptKey: string; submittedAt: string; receipt: LearnerWorkReceipt | null; revision: number; revisedFrom: LearnerWorkLink | null; work: LearnerWork | null }>;
}> {
  const saved = taskLedgerOf(input.state).drafts[input.stepId] ?? null;
  const rows: Array<{ clientEventId: string | null; payload: unknown; createdAt: Date }> = await db
    .select({ clientEventId: lessonShellEvents.clientEventId, payload: lessonShellEvents.payload, createdAt: lessonShellEvents.createdAt })
    .from(lessonShellEvents)
    .where(and(eq(lessonShellEvents.lessonSessionId, input.sessionId), eq(lessonShellEvents.stepId, input.stepId), eq(lessonShellEvents.eventType, ATTEMPT_EVENT_TYPE)))
    .orderBy(lessonShellEvents.createdAt);
  const attempts = rows.flatMap((row) => {
    const work = (row.payload as { work?: AttemptWork } | null)?.work;
    // Runtime-owned `<key>:verdict` rows of an unscored step share the event type.
    if (!work || !row.clientEventId || row.clientEventId.includes(":")) return [];
    return [{ attemptKey: row.clientEventId, work, createdAt: row.createdAt }];
  });
  const settled = await verdictReceipts(db, input.sessionId, attempts.map((a) => a.attemptKey));
  const receipts = await learnerWorkResumeReceipts(db, input);
  return {
    stepId: input.stepId,
    saved,
    receipt: receipts[input.stepId] ?? null,
    submissions: attempts.map((a) => ({
      attemptKey: a.attemptKey,
      submittedAt: new Date(a.createdAt).toISOString(),
      receipt: settled.get(a.attemptKey) ?? null,
      revision: a.work.revision,
      revisedFrom: a.work.revisedFrom ?? null,
      work: a.work.value ?? null,
    })),
  };
}
