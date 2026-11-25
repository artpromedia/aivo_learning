/**
 * C18 — the homework assignment's confirmed question and the learner's work
 * on it (homework-confirmation/1 + homework-work/1).
 *
 * A worksheet question reaches the helper as a READING of a source: a photo
 * that was recognized, or text somebody typed. Before this module the
 * service kept no record that anybody had agreed with the reading, a
 * correction orphaned the open session together with the learner's drafts,
 * and the hints given on a misread question stayed in the coaching context
 * of the corrected one. This module is the one adapter that binds the three
 * things together, on the stores that already exist (no new table):
 *
 *   1. THE QUESTION (assignment level). Its identity is the C2 coaching item
 *      id (`hw:<assignmentId>:<itemNumber>:<digest>`,
 *      lib/homework-coaching.ts); no second id is minted. Each item also has
 *      a forward-only QUESTION REVISION: the assignment version at which its
 *      source last changed (1 = as first recognized). It is the `revision`
 *      of the learner-work/v1 stimulus. A confirmation is a statement by the
 *      learner or an adult that a revision reads right. Revisions and
 *      confirmations are kept in the `confirmation` block of the assignment
 *      version row's provenance, beside the capture, recognition and
 *      correction provenance already there, and are carried forward by
 *      every correction. A confirmation names the digest of the source it
 *      confirmed, so a material correction of that item un-confirms it
 *      without any write.
 *
 *   2. THE WORK (attempt level). The learner's steps, edits and ink / photo
 *      references on one item are a `learner-work/v1` envelope (the durable
 *      work contract of @aivo/lesson-shell), saved under the authorized
 *      learner's homework session (the attempt) and the item number, in the
 *      session row's `runtimeState.work`. Optimistic `baseRevision`, replay
 *      of an identical retry, and a refusal of a stale writer are the same
 *      rules the lesson shell's draft route applies. The record names the
 *      question revision it is bound to. After a material correction the
 *      record is KEPT and reads as `conflict` / `question_corrected`; it is
 *      bound to the corrected question only by an explicit rebind, and only
 *      once that revision is confirmed.
 *
 *   3. THE COACHING CONTEXT. A turn on an item from before its question was
 *      corrected is not context for the corrected question: it is left out
 *      of the hint count, of this attempt's work ids and of the history sent
 *      to the model. Nothing is deleted from the stored transcript.
 *
 * Coaching is refused while an item's recognition is unconfirmed. Existing
 * clients send no confirmation, so the refusal applies to assignments under
 * the confirmation contract (see `HOMEWORK_CONFIRMATION_CONTRACT`); every
 * other assignment reads as `legacy_unrecorded` and is served as before.
 *
 * Nothing here holds or returns an answer key: the question is the source
 * text, choices and visual supports the learner already sees, and the work
 * is the learner's own. Log fields carry ids, revisions and counts only.
 */
import { createHash } from "node:crypto";
import { and, desc, eq } from "drizzle-orm";
import {
  homeworkArtifacts,
  homeworkAssignmentVersions,
  homeworkAssignments,
  homeworkIntakes,
  homeworkSessions,
  homeworkWorkInks,
  learners,
  scratchPadActivityLinks,
  scratchPadArtifacts,
  scratchPadRecognitionResults,
  scratchPadSessions,
} from "@aivo/db";
import {
  LEARNER_WORK_CONTRACT_VERSION,
  canonicalLearnerWorkResponse,
  learnerWorkArtifactRefs,
  learnerWorkShape,
  stableStringify,
  type LearnerWork,
  type LearnerWorkArtifactRef,
  type LearnerWorkReceipt,
  type LearnerWorkStimulus,
} from "@aivo/lesson-shell/client";
import { problemRowIdentityChoices, problemRowSourceChoiceList } from "./answer-withholding.js";
import { coachingItemId } from "./homework-coaching.js";

/**
 * The explicit-confirmation contract. An assignment is UNDER it when its
 * current version row says so: a client asked for it at upload or on a
 * correction (`confirmationContract` in the request body), or somebody
 * recorded a confirmation on it. Under the contract a photographed item is
 * `unconfirmed` until a confirmation of its current revision exists, and
 * coaching on it is refused.
 */
export const HOMEWORK_CONFIRMATION_CONTRACT = "homework-confirmation/1" as const;
/** The session work ledger's own version (`runtimeState.work.v`). */
export const HOMEWORK_WORK_ADAPTER_VERSION = "homework-work/1" as const;

const sha256 = (text: string): string => `sha256:${createHash("sha256").update(text, "utf8").digest("hex")}`;
const clean = (value: unknown): string => String(value ?? "").trim();
const cleanList = (value: unknown): string[] => (Array.isArray(value) ? value.map(clean).filter(Boolean) : []);
const record = (value: unknown): Record<string, unknown> =>
  value && typeof value === "object" && !Array.isArray(value) ? (value as Record<string, unknown>) : {};
const idPart = (value: string, max: number): string => value.replace(/[^A-Za-z0-9._-]/g, "_").slice(0, max) || "none";

export type HomeworkActor = "learner" | "adult";

/**
 * Who is acting on the learner's homework: the learner (their own token), or
 * an adult acting for them (the owning parent, an audited admin). Decided
 * from the verified token only.
 */
export function homeworkActor(
  authUser: { sub?: unknown; role?: unknown; learnerId?: unknown },
  learnerId: string,
): HomeworkActor {
  if (authUser.sub === learnerId || authUser.learnerId === learnerId) return "learner";
  return String(authUser.role ?? "").toUpperCase() === "LEARNER" ? "learner" : "adult";
}

// ── the question as its source reads ────────────────────────────────────────

/** One assignment item's SOURCE: what the page (or the typed text) says. */
export interface HomeworkSourceQuestion {
  questionIndex: number;
  /** The item number the session, the transcript and the drafts key on. */
  itemNumber: string;
  text: string;
  choices: string[];
  visualSupports: string[];
  /** The recognizer flagged this reading as below its confirm threshold. */
  needsConfirmation: boolean;
  corrected: boolean;
  /** The recognizer's whole-item reading confidence (0..1), when it gave one. */
  confidence: number | null;
  /** Where that confidence came from: "runtime" | "heuristic" | "typed" | "pdf_text". */
  confidenceSource: string | null;
  /** `sha256:<hex>` of the text, choices and visual supports. */
  digest: string;
  /** The item as the helper serves it (the adapted wording when there is one). */
  served: { text: string; choices: string[] | null };
}

export function homeworkSourceDigest(source: Pick<HomeworkSourceQuestion, "text" | "choices" | "visualSupports">): string {
  return sha256(stableStringify({ text: source.text, choices: source.choices, visualSupports: source.visualSupports }));
}

/**
 * The assignment's items as their source reads. The item number is the one
 * the routes resolve (`problem_number ?? number ?? position` of the row the
 * helper serves: the adapted row when the assignment was adapted, else the
 * recognized row). The source is the RECOGNIZED row at the same position,
 * so re-adapting the wording for a changed profile never changes a source
 * digest; only a correction of the recognized question does.
 */
export function homeworkSourceQuestions(assignment: {
  extractedProblems?: unknown;
  adaptedProblems?: unknown;
}): HomeworkSourceQuestion[] {
  const extracted = Array.isArray(assignment.extractedProblems) ? assignment.extractedProblems : [];
  const adapted = Array.isArray(assignment.adaptedProblems) ? assignment.adaptedProblems : [];
  const served = adapted.length > 0 ? adapted : extracted;
  return served.map((servedRow: unknown, i: number) => {
    const numbered = record(servedRow);
    const sourceRow: unknown = extracted[i] ?? servedRow;
    const src = record(sourceRow);
    const text =
      typeof sourceRow === "string"
        ? sourceRow.trim()
        : clean(src.problem_text || src.text || src.prompt || src.original || src.adapted);
    const choices = cleanList(problemRowSourceChoiceList(src));
    const visualSupports = Array.isArray(src.visual_supports)
      ? cleanList(src.visual_supports)
      : src.diagram_description
        ? [`Diagram: ${clean(src.diagram_description)}`]
        : [];
    const source = { text, choices, visualSupports };
    return {
      questionIndex: i,
      itemNumber: String(numbered.problem_number ?? numbered.number ?? i + 1),
      ...source,
      needsConfirmation: Boolean(src.needs_confirmation ?? src.needsConfirmation),
      corrected: Boolean(src.corrected),
      confidence: typeof src.confidence === "number" ? src.confidence : null,
      confidenceSource: typeof src.confidence_source === "string" ? src.confidence_source : null,
      digest: homeworkSourceDigest(source),
      // The same reading of a stored row the routes use
      // (normalizeHomeworkProblem + resolveCurrentHomeworkProblem), so the id
      // built from it is the C2 item id of the turn. The choices are the
      // ones the id's digest covers (CR-D: `problemRowIdentityChoices`),
      // not the ones the guards read.
      served: {
        text:
          typeof servedRow === "string"
            ? servedRow.trim()
            : clean(numbered.adapted || numbered.original || numbered.problem_text || numbered.text || numbered.prompt),
        choices: problemRowIdentityChoices(numbered),
      },
    };
  });
}

/** The C2 item id of one assignment item (`coachingItemId`). No second identity exists. */
export function homeworkQuestionId(assignmentId: string, q: Pick<HomeworkSourceQuestion, "itemNumber" | "served">): string {
  return coachingItemId({
    assignmentId,
    sessionId: "",
    item: { itemNumber: q.itemNumber, text: q.served.text, choices: q.served.choices },
  });
}

// ── the confirmation ledger (version row provenance) ────────────────────────

/** The revision of one item's source: the assignment version that last changed it. */
export interface HomeworkSourceRevision {
  revision: number;
  digest: string;
  at: string;
}

/** A recorded statement that one item's source reads right. */
export interface HomeworkConfirmationRecord {
  revision: number;
  /** The digest of the source that was confirmed. */
  digest: string;
  by: HomeworkActor;
  bySub: string | null;
  at: string;
  /** The assignment version the confirmation was made on. */
  version: number;
}

/** `provenance.confirmation` of an assignment version row. */
export interface HomeworkConfirmationLedger {
  contract?: typeof HOMEWORK_CONFIRMATION_CONTRACT;
  sources?: Record<string, HomeworkSourceRevision>;
  items?: Record<string, HomeworkConfirmationRecord>;
}

/** Read a stored ledger. Tolerant: a row written before C18 has none. */
export function confirmationLedgerOf(provenance: unknown): HomeworkConfirmationLedger {
  const raw = record(record(provenance).confirmation);
  const sources: Record<string, HomeworkSourceRevision> = {};
  for (const [key, value] of Object.entries(record(raw.sources))) {
    const row = record(value);
    if (typeof row.revision === "number" && typeof row.digest === "string") {
      sources[key] = { revision: row.revision, digest: row.digest, at: typeof row.at === "string" ? row.at : "" };
    }
  }
  const items: Record<string, HomeworkConfirmationRecord> = {};
  for (const [key, value] of Object.entries(record(raw.items))) {
    const row = record(value);
    if (typeof row.revision !== "number" || typeof row.digest !== "string") continue;
    items[key] = {
      revision: row.revision,
      digest: row.digest,
      by: row.by === "learner" ? "learner" : "adult",
      bySub: typeof row.bySub === "string" ? row.bySub : null,
      at: typeof row.at === "string" ? row.at : "",
      version: typeof row.version === "number" ? row.version : row.revision,
    };
  }
  return {
    ...(raw.contract === HOMEWORK_CONFIRMATION_CONTRACT ? { contract: HOMEWORK_CONFIRMATION_CONTRACT } : {}),
    ...(Object.keys(sources).length > 0 ? { sources } : {}),
    ...(Object.keys(items).length > 0 ? { items } : {}),
  };
}

const ledgerIsEmpty = (ledger: HomeworkConfirmationLedger): boolean =>
  !ledger.contract && !ledger.sources && !ledger.items;

/**
 * The ledger of the version a correction writes. Every item whose source
 * changed takes the new version as its revision; an item whose source did
 * not change keeps its revision and its confirmation. Returns `null` when
 * there is nothing to record (an untracked assignment with no changed item).
 */
export function nextConfirmationLedger(input: {
  prior: HomeworkConfirmationLedger;
  before: HomeworkSourceQuestion[];
  after: HomeworkSourceQuestion[];
  newVersion: number;
  at: string;
  /** The request asked for the confirmation contract. */
  optIn?: boolean;
}): { ledger: HomeworkConfirmationLedger | null; changedItems: string[] } {
  const was = new Map(input.before.map((q) => [q.itemNumber, q.digest]));
  const sources: Record<string, HomeworkSourceRevision> = { ...(input.prior.sources ?? {}) };
  const changedItems: string[] = [];
  for (const q of input.after) {
    if (was.get(q.itemNumber) === q.digest) continue;
    sources[q.itemNumber] = { revision: input.newVersion, digest: q.digest, at: input.at };
    changedItems.push(q.itemNumber);
  }
  const ledger: HomeworkConfirmationLedger = {
    ...(input.prior.contract || input.optIn ? { contract: HOMEWORK_CONFIRMATION_CONTRACT } : {}),
    ...(Object.keys(sources).length > 0 ? { sources } : {}),
    ...(input.prior.items ? { items: input.prior.items } : {}),
  };
  return { ledger: ledgerIsEmpty(ledger) ? null : ledger, changedItems };
}

/** True when the request body asks for the confirmation contract. */
export function requestsConfirmationContract(body: unknown): boolean {
  return record(body).confirmationContract === HOMEWORK_CONFIRMATION_CONTRACT;
}

// ── recognition state ───────────────────────────────────────────────────────

/**
 *   - `confirmed`: a recorded confirmation matches the item's current
 *     source, or the source is text somebody typed (confirmed by
 *     authorship: there is no recognition to agree with);
 *   - `unconfirmed`: a photographed item under the contract with no
 *     matching confirmation. Coaching on it is refused;
 *   - `legacy_unrecorded`: a photographed item of an assignment that is not
 *     under the contract. No confirmation was ever recorded for it, and
 *     none is claimed; it is served the way it was before the contract.
 */
export type HomeworkRecognitionStatus = "confirmed" | "unconfirmed" | "legacy_unrecorded";
/** How a `confirmed` item came to be confirmed. */
export type HomeworkRecognitionBasis = "explicit" | "typed_source" | "stage_intake";
/** Why an item is `unconfirmed`. Stable codes. */
export type HomeworkRecognitionReason = "never_confirmed" | "recognition_uncertain" | "corrected_since_confirmation";

export interface HomeworkItemRecognition {
  itemNumber: string;
  questionIndex: number;
  /**
   * The question's identity: the C2 coaching item id of the item as it is
   * served now (the id every coaching block already carries as `itemId`).
   * It changes when the question is corrected and when its wording is
   * re-adapted for a changed profile.
   */
  questionId: string;
  /** Forward-only: the assignment version at which this item's source last changed. */
  revision: number;
  /** When that revision was written; null for an item never corrected. */
  revisedAt: string | null;
  status: HomeworkRecognitionStatus;
  basis: HomeworkRecognitionBasis | null;
  reason: HomeworkRecognitionReason | null;
  confirmedBy: HomeworkActor | null;
  confirmedAt: string | null;
  coachingBlocked: boolean;
  sourceDigest: string;
  question: { text: string; choices: string[]; visualSupports: string[] };
  needsConfirmation: boolean;
  confidence: number | null;
  confidenceSource: string | null;
}

export interface HomeworkRecognitionState {
  assignmentId: string;
  assignmentVersion: number;
  /** The contract the assignment is under, or null (legacy). */
  contract: typeof HOMEWORK_CONFIRMATION_CONTRACT | null;
  /** The original source every revision reads: the uploaded page, or typed text. */
  source: { kind: "photo" | "typed"; artifactId: string | null };
  items: HomeworkItemRecognition[];
}

/** A stage-route intake confirmation that is bound to the assignment's current version. */
export interface BoundIntakeConfirmation {
  itemNumber: string | null;
  questionIndex: number | null;
  by: HomeworkActor | null;
  at: string | null;
}

interface AssignmentLike {
  id: string;
  currentVersion?: number | null;
  artifactId?: string | null;
  originalFileType?: string | null;
  extractedProblems?: unknown;
  adaptedProblems?: unknown;
}

function sourceOf(assignment: AssignmentLike, provenance: unknown): HomeworkRecognitionState["source"] {
  const artifactId = assignment.artifactId ?? null;
  const captured = record(record(provenance).capture).source;
  // The capture record says what the source is (rows written since C18). An
  // older row is typed when it has no stored page and a text file type.
  const typed =
    !artifactId &&
    (captured === "typed" || (captured !== "photo" && String(assignment.originalFileType ?? "").toLowerCase().startsWith("text/")));
  return { kind: typed ? "typed" : "photo", artifactId };
}

/** The recognition state of every item, from stored rows only. Pure. */
export function homeworkRecognitionState(input: {
  assignment: AssignmentLike;
  /** The current version row's provenance (null for an upload that predates version rows). */
  provenance: unknown;
  intake?: BoundIntakeConfirmation | null;
}): HomeworkRecognitionState {
  const { assignment } = input;
  const ledger = confirmationLedgerOf(input.provenance);
  const source = sourceOf(assignment, input.provenance);
  const capture = record(record(input.provenance).capture);
  const tracked = ledger.contract === HOMEWORK_CONFIRMATION_CONTRACT;
  const items = homeworkSourceQuestions(assignment).map((q): HomeworkItemRecognition => {
    const sourceRevision = ledger.sources?.[q.itemNumber];
    const confirmation = ledger.items?.[q.itemNumber];
    const base = {
      itemNumber: q.itemNumber,
      questionIndex: q.questionIndex,
      questionId: homeworkQuestionId(assignment.id, q),
      revision: sourceRevision?.revision ?? 1,
      revisedAt: sourceRevision?.at || null,
      sourceDigest: q.digest,
      question: { text: q.text, choices: q.choices, visualSupports: q.visualSupports },
      needsConfirmation: q.needsConfirmation,
      confidence: q.confidence,
      confidenceSource: q.confidenceSource,
    };
    const confirmed = (
      basis: HomeworkRecognitionBasis,
      by: HomeworkActor | null,
      at: string | null,
    ): HomeworkItemRecognition => ({
      ...base,
      status: "confirmed",
      basis,
      reason: null,
      confirmedBy: by,
      confirmedAt: at,
      coachingBlocked: false,
    });
    if (confirmation && confirmation.digest === q.digest) return confirmed("explicit", confirmation.by, confirmation.at || null);
    if (source.kind === "typed") {
      return confirmed(
        "typed_source",
        capture.capturedByRole === "learner" || capture.capturedByRole === "adult" ? capture.capturedByRole : null,
        sourceRevision?.at || (typeof capture.capturedAt === "string" ? capture.capturedAt : null),
      );
    }
    const intake = input.intake;
    if (intake && (intake.itemNumber === q.itemNumber || (intake.itemNumber === null && intake.questionIndex === q.questionIndex))) {
      return confirmed("stage_intake", intake.by, intake.at);
    }
    if (!tracked) {
      return { ...base, status: "legacy_unrecorded", basis: null, reason: null, confirmedBy: null, confirmedAt: null, coachingBlocked: false };
    }
    return {
      ...base,
      status: "unconfirmed",
      basis: null,
      reason: confirmation ? "corrected_since_confirmation" : q.needsConfirmation ? "recognition_uncertain" : "never_confirmed",
      confirmedBy: null,
      confirmedAt: null,
      coachingBlocked: true,
    };
  });
  return {
    assignmentId: assignment.id,
    assignmentVersion: assignment.currentVersion ?? 1,
    contract: tracked ? HOMEWORK_CONFIRMATION_CONTRACT : null,
    source,
    items,
  };
}

async function currentVersionProvenance(db: any, assignment: AssignmentLike): Promise<unknown> {
  const [row] = await db
    .select({ provenance: homeworkAssignmentVersions.provenance })
    .from(homeworkAssignmentVersions)
    .where(
      and(
        eq(homeworkAssignmentVersions.assignmentId, assignment.id),
        eq(homeworkAssignmentVersions.version, assignment.currentVersion ?? 1),
      ),
    )
    .limit(1);
  return row?.provenance ?? null;
}

/**
 * The stage route's own confirmation of this assignment: a learning-svc
 * homework intake that is `confirmed` and bound to the assignment's CURRENT
 * version (a material correction resets the intake to pending and rebinds
 * it to the new version, so a stale one never matches). It confirms the one
 * question the intake selected.
 */
async function boundIntakeConfirmation(db: any, assignment: AssignmentLike & { learnerId?: string }): Promise<BoundIntakeConfirmation | null> {
  const [intake] = await db
    .select()
    .from(homeworkIntakes)
    .where(eq(homeworkIntakes.assignmentId, assignment.id))
    .orderBy(desc(homeworkIntakes.createdAt))
    .limit(1);
  if (!intake || intake.status !== "confirmed" || intake.assignmentId !== assignment.id) return null;
  if (intake.assignmentVersion !== (assignment.currentVersion ?? 1)) return null;
  if (assignment.learnerId && intake.learnerId !== assignment.learnerId) return null;
  const objective = record(intake.confirmedObjective);
  const guess = record(intake.objectiveGuess);
  const questionNumber = typeof objective.questionNumber === "number" ? String(objective.questionNumber) : null;
  const selected = typeof guess.selectedQuestionIndex === "number" ? guess.selectedQuestionIndex : null;
  let by: HomeworkActor | null = null;
  if (typeof intake.confirmedBy === "string" && assignment.learnerId) {
    const [learner] = await db
      .select({ userId: learners.userId })
      .from(learners)
      .where(eq(learners.id, assignment.learnerId))
      .limit(1);
    by = intake.confirmedBy === assignment.learnerId || intake.confirmedBy === learner?.userId ? "learner" : "adult";
  }
  return {
    itemNumber: questionNumber,
    questionIndex: questionNumber === null ? (selected ?? 0) : null,
    by,
    at: intake.confirmedAt instanceof Date ? intake.confirmedAt.toISOString() : intake.confirmedAt ? String(intake.confirmedAt) : null,
  };
}

/**
 * Load the recognition state of an assignment (one read of its current
 * version row; a second, of the bound stage intake, only when an item is
 * otherwise unconfirmed).
 */
export async function loadHomeworkRecognition(
  db: any,
  assignment: AssignmentLike & { learnerId?: string },
): Promise<HomeworkRecognitionState> {
  const provenance = await currentVersionProvenance(db, assignment);
  const state = homeworkRecognitionState({ assignment, provenance });
  if (!state.items.some((item) => item.status === "unconfirmed")) return state;
  const intake = await boundIntakeConfirmation(db, assignment).catch(() => null);
  return intake ? homeworkRecognitionState({ assignment, provenance, intake }) : state;
}

/**
 * One item as a client reads it. `uncertainSpans` is always empty and
 * `uncertainSpansAvailable` always false: the recognizer stores one
 * confidence per item (`confidence`, `needsConfirmation`), never per span or
 * token, and no span is made up from it. A client asks the learner to check
 * the whole question.
 */
export function clientRecognitionItem(item: HomeworkItemRecognition): Record<string, unknown> {
  const { sourceDigest: _digest, revision, ...rest } = item;
  return { ...rest, questionRevision: revision, uncertainSpans: [], uncertainSpansAvailable: false };
}

/** What a client reads: the state without the internal digests. */
export function clientRecognition(state: HomeworkRecognitionState): Record<string, unknown> {
  return {
    contract: state.contract,
    /** True when coaching waits for a confirmation on this assignment. */
    required: state.contract !== null,
    assignmentId: state.assignmentId,
    assignmentVersion: state.assignmentVersion,
    source: state.source,
    unconfirmedCount: state.items.filter((item) => item.status === "unconfirmed").length,
    items: state.items.map(clientRecognitionItem),
  };
}

export function recognitionItem(state: HomeworkRecognitionState, itemNumber: unknown): HomeworkItemRecognition | null {
  if (itemNumber === undefined || itemNumber === null) return state.items[0] ?? null;
  const wanted = String(itemNumber);
  return state.items.find((item) => item.itemNumber === wanted) ?? null;
}

// ── refusals ────────────────────────────────────────────────────────────────

export interface HomeworkWorkRefusal {
  status: 400 | 403 | 404 | 409 | 413 | 422;
  body: Record<string, unknown>;
}

const itemRef = (item: HomeworkItemRecognition) => ({
  itemNumber: item.itemNumber,
  questionIndex: item.questionIndex,
  questionId: item.questionId,
  questionRevision: item.revision,
  status: item.status,
  reason: item.reason,
});

/** 409 `unconfirmed_question`: no cue, no hint, nothing about the problem. */
const unconfirmedQuestion = (state: HomeworkRecognitionState, item: HomeworkItemRecognition): HomeworkWorkRefusal => ({
  status: 409,
  body: {
    error: "Check that this question reads right before asking for help.",
    code: "unconfirmed_question",
    retryable: false,
    assignmentId: state.assignmentId,
    assignmentVersion: state.assignmentVersion,
    question: itemRef(item),
  },
});

/** 409 `stale_question_revision`: the caller is on a question that has since changed. */
const staleQuestion = (state: HomeworkRecognitionState, item: HomeworkItemRecognition): HomeworkWorkRefusal => ({
  status: 409,
  body: {
    error: "This question changed. Reload it first.",
    code: "stale_question_revision",
    retryable: false,
    assignmentId: state.assignmentId,
    assignmentVersion: state.assignmentVersion,
    question: itemRef(item),
  },
});

/** Does a request's question identity (`questionId` and/or `questionRevision`, both optional) name the current question? */
function questionIsStale(item: HomeworkItemRecognition, claimed: { questionId?: unknown; questionRevision?: unknown }): boolean {
  if (typeof claimed.questionRevision === "number" && claimed.questionRevision !== item.revision) return true;
  return typeof claimed.questionId === "string" && claimed.questionId !== item.questionId;
}

/**
 * May a piece of work be bound to this item, as the caller names it? Only to
 * the question as it reads NOW and only once it is confirmed: an unknown
 * item is 422 `invalid_problem_number`, another revision or id is 409
 * `stale_question_revision`, and an item that is not `confirmed` (an
 * unconfirmed reading, or a legacy reading nobody agreed with) is 409
 * `unconfirmed_question`. Used by the homework ink route.
 */
export function confirmedHomeworkQuestion(
  state: HomeworkRecognitionState,
  itemNumber: unknown,
  claimed: { questionRevision: number; questionId?: unknown },
): { ok: true; item: HomeworkItemRecognition } | { ok: false; refusal: HomeworkWorkRefusal } {
  const item = recognitionItem(state, itemNumber);
  if (!item || itemNumber === undefined || itemNumber === null) {
    return { ok: false, refusal: { status: 422, body: { error: "Selected problem number does not exist on this assignment", code: "invalid_problem_number" } } };
  }
  if (questionIsStale(item, claimed)) return { ok: false, refusal: staleQuestion(state, item) };
  if (item.status !== "confirmed") return { ok: false, refusal: unconfirmedQuestion(state, item) };
  return { ok: true, item };
}

/** May a NEW session start on this item? Not while its recognition is unconfirmed. */
export function homeworkStartGate(state: HomeworkRecognitionState, questionIndex: unknown): HomeworkWorkRefusal | null {
  const item = state.items[typeof questionIndex === "number" ? questionIndex : 0] ?? null;
  return item && item.coachingBlocked ? unconfirmedQuestion(state, item) : null;
}

// ── the work ledger (session runtimeState.work) ─────────────────────────────

/** Who confirmed an interpretation, stamped at the save that confirmed it. */
export interface HomeworkWorkConfirmation {
  by: HomeworkActor;
  at: string;
  digest: string;
}

/** The learner's saved work on one item of one attempt (homework session). */
export interface HomeworkWorkRecord {
  itemNumber: string;
  /** The work revision; the next save names it as `baseRevision`. */
  revision: number;
  savedAt: string;
  /** The question this work is bound to: its id and revision when it was saved or rebound. */
  questionId: string;
  stimulusRevision: number;
  stimulusDigest: string;
  /** learner-work/v1. `stimulus` is the question as bound, written by the service. */
  work: LearnerWork;
  workDigest: string;
  confirmations: Record<string, HomeworkWorkConfirmation>;
  /** Every explicit rebind to a corrected question, oldest first. */
  rebinds?: Array<{ fromQuestionRevision: number; toQuestionRevision: number; at: string; workRevision: number }>;
}

export function homeworkWorkLedgerOf(runtimeState: unknown): Record<string, HomeworkWorkRecord> {
  const items = record(record(record(runtimeState).work).items);
  const out: Record<string, HomeworkWorkRecord> = {};
  for (const [key, value] of Object.entries(items)) {
    const row = record(value);
    if (typeof row.revision !== "number" || typeof row.stimulusRevision !== "number" || !row.work) continue;
    out[key] = row as unknown as HomeworkWorkRecord;
  }
  return out;
}

function withWorkRecord(runtimeState: unknown, saved: HomeworkWorkRecord): Record<string, unknown> {
  const prev = record(runtimeState);
  return {
    ...prev,
    work: { v: HOMEWORK_WORK_ADAPTER_VERSION, items: { ...homeworkWorkLedgerOf(prev), [saved.itemNumber]: saved } },
  };
}

/** The question as the work envelope carries it: revision, original source, reading. */
export function homeworkStimulus(state: HomeworkRecognitionState, item: HomeworkItemRecognition): LearnerWorkStimulus {
  return {
    revision: item.revision,
    ref:
      state.source.kind === "photo" && state.source.artifactId
        ? { kind: "photo", artifactId: state.source.artifactId, assignmentId: state.assignmentId }
        : null,
    interpretation: { status: item.status === "confirmed" ? "confirmed" : "unconfirmed", text: item.question.text.slice(0, 2000) },
  };
}

/** The id of the saved work on one item of one attempt. Stable across its revisions. */
export function homeworkWorkId(sessionId: string, itemNumber: string): string {
  return `hw-work:${idPart(sessionId, 64)}:${idPart(itemNumber, 32)}`;
}

/**
 * The id a coaching action's `work_ref` names a piece of saved work by: the
 * whole record at a work revision, or one step (part) of it. It takes the
 * place of the transcript `msg-<index>` work id on a turn that is bound to
 * saved work.
 */
export function homeworkWorkRefId(itemNumber: string, workRevision: number, partId?: string | null): string {
  const base = `work:${idPart(itemNumber, 32)}:r${workRevision}`;
  return partId ? `${base}:${idPart(partId, 64)}` : base;
}

const stepIdOf = (itemNumber: string): string => `hw-item:${idPart(itemNumber, 32)}`;
const itemKeyOf = (assignmentId: string, itemNumber: string): string => `hw:${idPart(assignmentId, 64)}:${idPart(itemNumber, 32)}`;
const boundToCurrent = (saved: HomeworkWorkRecord, item: HomeworkItemRecognition | null): boolean =>
  item !== null && saved.stimulusRevision === item.revision && saved.stimulusDigest === item.sourceDigest;

interface WorkScope {
  sessionId: string;
  assignmentId: string;
}

/** A `draft` or `conflict` receipt (learner-work/v1). Saving work never scores. */
export function homeworkWorkReceipt(
  scope: WorkScope,
  saved: HomeworkWorkRecord,
  status: "draft" | "conflict",
  reasonCode: string | null,
): LearnerWorkReceipt {
  return {
    contractVersion: LEARNER_WORK_CONTRACT_VERSION,
    status,
    lessonSessionId: scope.sessionId,
    stepId: stepIdOf(saved.itemNumber),
    binding: { itemKey: itemKeyOf(scope.assignmentId, saved.itemNumber), itemVersion: saved.stimulusRevision, planVersion: 0 },
    revision: saved.revision,
    workDigest: saved.workDigest,
    stimulus: {
      revision: saved.stimulusRevision,
      digest: saved.stimulusDigest,
      confirmed: saved.work.stimulus?.interpretation.status === "confirmed",
    },
    attemptKey: null,
    revisedFrom: null,
    countsTowardMastery: false,
    reasonCode,
    recordedAt: saved.savedAt,
  };
}

/** The parts of a record that are the learner's own confirmed statements. */
function confirmedWorkParts(saved: HomeworkWorkRecord): Array<{ id: string; kind: string; text: string | null }> {
  const out: Array<{ id: string; kind: string; text: string | null }> = [];
  for (const part of saved.work.parts) {
    if (part.kind === "typed_step" || part.kind === "edit") out.push({ id: part.id, kind: part.kind, text: part.text });
    else if (part.kind === "artifact" && part.interpretation.status === "confirmed") {
      out.push({ id: part.id, kind: `artifact:${part.ref.kind}`, text: part.interpretation.text });
    }
  }
  return out;
}

/**
 * The record as a client reads it. While it is bound to the question's
 * current revision the stimulus shows that revision's live confirmation
 * status; after a correction it keeps the question it was written for and
 * reads `conflict` / `question_corrected` until it is rebound.
 */
export function projectHomeworkWork(
  scope: WorkScope,
  saved: HomeworkWorkRecord,
  state: HomeworkRecognitionState | null,
): Record<string, unknown> {
  const item = state ? recognitionItem(state, saved.itemNumber) : null;
  const current = boundToCurrent(saved, item);
  const value: LearnerWork =
    current && state && item ? { ...saved.work, stimulus: homeworkStimulus(state, item) } : saved.work;
  const shown = { ...saved, work: value };
  return {
    workId: homeworkWorkId(scope.sessionId, saved.itemNumber),
    workRevision: saved.revision,
    itemNumber: saved.itemNumber,
    attemptId: scope.sessionId,
    savedAt: saved.savedAt,
    /** The question this work is bound to. `questionId` is the live id while the binding is current. */
    questionId: current && item ? item.questionId : saved.questionId,
    questionRevision: saved.stimulusRevision,
    current,
    rebindRequired: !current,
    value,
    receipt: current
      ? homeworkWorkReceipt(scope, shown, "draft", null)
      : homeworkWorkReceipt(scope, shown, "conflict", item ? "question_corrected" : "question_removed"),
    /** The steps a check request may select (`selectedStepId`), with the work id a coaching reply names each by. */
    steps: current
      ? confirmedWorkParts(saved).map((part) => ({ stepId: part.id, kind: part.kind, workRef: homeworkWorkRefId(saved.itemNumber, saved.revision, part.id) }))
      : [],
    rebinds: saved.rebinds ?? [],
  };
}

/** What session start / state / the work read return for the whole attempt. */
export function homeworkWorkView(input: {
  sessionId: string;
  assignmentId: string;
  runtimeState: unknown;
  recognition: HomeworkRecognitionState | null;
}): Record<string, unknown> {
  const scope = { sessionId: input.sessionId, assignmentId: input.assignmentId };
  const ledger = homeworkWorkLedgerOf(input.runtimeState);
  return {
    adapter: HOMEWORK_WORK_ADAPTER_VERSION,
    contract: LEARNER_WORK_CONTRACT_VERSION,
    attemptId: input.sessionId,
    items: Object.fromEntries(
      Object.values(ledger).map((saved) => [saved.itemNumber, projectHomeworkWork(scope, saved, input.recognition)]),
    ),
  };
}

/**
 * The saved draft of one item as completion evidence reads it
 * (lib/homework-completion-evidence.ts), with the learner's confirmed work
 * on the CURRENT question added as `confirmedWork`. Work bound to a question
 * that has since been corrected is not check context until it is rebound.
 */
export function draftWithConfirmedWork(
  draft: unknown,
  runtimeState: unknown,
  itemNumber: string | null,
  state: HomeworkRecognitionState | null,
): unknown {
  if (itemNumber === null || !state) return draft;
  const saved = homeworkWorkLedgerOf(runtimeState)[itemNumber];
  if (!saved || !boundToCurrent(saved, recognitionItem(state, itemNumber))) return draft;
  const pieces = confirmedWorkParts(saved).flatMap((part) => (part.text && part.text.trim() ? [part.text.trim()] : []));
  if (pieces.length === 0) return draft;
  return { ...record(draft), confirmedWork: pieces };
}

/** `runtimeState.drafts` with every item's confirmed work folded in. */
export function draftsWithConfirmedWork(runtimeState: unknown, state: HomeworkRecognitionState | null): unknown {
  const drafts = record(record(runtimeState).drafts);
  if (!state) return drafts;
  const out: Record<string, unknown> = { ...drafts };
  for (const itemNumber of Object.keys(homeworkWorkLedgerOf(runtimeState))) {
    const merged = draftWithConfirmedWork(drafts[itemNumber], runtimeState, itemNumber, state);
    if (merged !== undefined) out[itemNumber] = merged;
  }
  return out;
}

// ── the coaching gate ───────────────────────────────────────────────────────

export interface HomeworkTurnGate {
  /** Set when the turn may not be coached. Nothing was stored or charged. */
  refusal: HomeworkWorkRefusal | null;
  /** Stamped on the stored learner turn: ids and revisions only. */
  stamp: Record<string, unknown>;
  /** The saved-work id that names this turn's work in the coaching context, when the turn is bound to saved work. */
  workRef: string | null;
}

/**
 * May the helper coach on this item now, and what is the turn bound to?
 *
 *   - `unconfirmed_question`: the item's recognition is not confirmed;
 *   - `stale_question_revision`: the request names a question id or revision
 *     (`questionId`, `questionRevision`; both optional) that is no longer
 *     the current one, so a late request never lands on a corrected
 *     question;
 *   - `stale_work_revision`: the request names saved work (`workId`,
 *     `workRevision`) that is not the attempt's saved revision;
 *   - `work_rebind_required`: that work is still bound to the question as it
 *     read before a correction;
 *   - `invalid_work_step`: `selectedStepId` is not a confirmed step of it.
 *
 * A request that names nothing is gated on confirmation alone (existing
 * clients). A refusal carries no cue, no hint and nothing about the problem.
 */
export function homeworkTurnGate(
  state: HomeworkRecognitionState | null,
  input: { sessionId: string; runtimeState: unknown; itemNumber: unknown; body: unknown },
): HomeworkTurnGate {
  const open: HomeworkTurnGate = { refusal: null, stamp: {}, workRef: null };
  const item = state ? recognitionItem(state, input.itemNumber) : null;
  if (!state || !item) return open;
  const body = record(input.body);
  const refuse = (refusal: HomeworkWorkRefusal): HomeworkTurnGate => ({ refusal, stamp: {}, workRef: null });
  if (questionIsStale(item, body)) return refuse(staleQuestion(state, item));
  if (item.coachingBlocked) return refuse(unconfirmedQuestion(state, item));
  const stamp: Record<string, unknown> = { questionRevision: item.revision };
  if (body.workId === undefined && body.workRevision === undefined && body.selectedStepId === undefined) {
    return { refusal: null, stamp, workRef: null };
  }
  const scope = { sessionId: input.sessionId, assignmentId: state.assignmentId };
  const saved = homeworkWorkLedgerOf(input.runtimeState)[item.itemNumber];
  const workId = homeworkWorkId(input.sessionId, item.itemNumber);
  if (!saved || body.workId !== workId || body.workRevision !== saved.revision) {
    return refuse({
      status: 409,
      body: {
        error: "Your saved work changed. Reload it first.",
        code: "stale_work_revision",
        retryable: false,
        current: saved ? { workId, workRevision: saved.revision } : null,
      },
    });
  }
  if (!boundToCurrent(saved, item)) {
    return refuse({
      status: 409,
      body: {
        error: "This question was corrected. Move your saved work to the corrected question first.",
        code: "work_rebind_required",
        retryable: false,
        current: projectHomeworkWork(scope, saved, state),
        question: itemRef(item),
      },
    });
  }
  const selected = body.selectedStepId;
  if (selected !== undefined && selected !== null) {
    if (typeof selected !== "string" || !confirmedWorkParts(saved).some((part) => part.id === selected)) {
      return refuse({ status: 422, body: { error: "That step is not part of your saved work", code: "invalid_work_step" } });
    }
  }
  const selectedStepId = typeof selected === "string" ? selected : null;
  const workRef = homeworkWorkRefId(item.itemNumber, saved.revision, selectedStepId);
  return {
    refusal: null,
    stamp: { ...stamp, workRef: { workId, workRevision: saved.revision, selectedStepId, ref: workRef } },
    workRef,
  };
}

/**
 * The stored transcript as coaching context: same length and indexes, with
 * `null` in place of every turn on an item from before that item's question
 * was last corrected. A learner turn is stale when it was stamped with an
 * older question revision (or, for a turn stored before the stamp existed,
 * when it is older than the correction); the reply that follows a stale
 * learner turn on the same item is stale with it.
 */
export function currentCoachingTurns<T>(messages: readonly T[], state: HomeworkRecognitionState | null): Array<T | null> {
  if (!state) return [...messages];
  const byItem = new Map(state.items.filter((item) => item.revisedAt).map((item) => [item.itemNumber, item]));
  if (byItem.size === 0) return [...messages];
  const staleOwn = (row: Record<string, unknown>, item: HomeworkItemRecognition): boolean => {
    if (typeof row.questionRevision === "number") return row.questionRevision < item.revision;
    const at = typeof row.timestamp === "string" ? Date.parse(row.timestamp) : NaN;
    const revisedAt = Date.parse(item.revisedAt ?? "");
    return Number.isFinite(at) && Number.isFinite(revisedAt) && at < revisedAt;
  };
  const out: Array<T | null> = [];
  let lastUserItem: string | null = null;
  let lastUserStale: boolean | null = null;
  for (const m of messages) {
    const row = record(m);
    const stamped = row.problemNumber == null ? null : String(row.problemNumber);
    const item = stamped === null ? undefined : byItem.get(stamped);
    let stale = false;
    if (row.role === "user") {
      stale = item ? staleOwn(row, item) : false;
      lastUserItem = stamped;
      lastUserStale = stale;
    } else if (item) {
      stale = lastUserStale !== null && lastUserItem === stamped ? lastUserStale : staleOwn(row, item);
    }
    out.push(stale ? null : m);
  }
  return out;
}

// ── artifact references ─────────────────────────────────────────────────────

interface ArtifactScope {
  sessionId: string;
  tenantId: string | null;
  learnerId: string;
  stepId: string;
}

const notAuthorized = (where: string): HomeworkWorkRefusal => ({
  status: 403,
  // One answer for "no such artifact" and "another learner's artifact".
  body: { error: "That piece of work cannot be attached here.", code: "work_artifact_not_authorized", retryable: false, where },
});
const mismatch = (code: string, where: string): HomeworkWorkRefusal => ({
  status: 409,
  body: { error: "That piece of work does not belong to this question.", code, retryable: false, where },
});

/** The id prefix of a homework ink artifact (`homework_work_inks.id`); every other ink reference is a scratch pad's. */
export const HOMEWORK_INK_ID_PREFIX = "hwink_" as const;

/**
 * A homework ink reference: the ink row exists, belongs to this learner and
 * tenant, was drawn in THIS session for THIS item, and the reference names
 * its current revision. Homework ink has no recognition record, so a
 * reference that names one is not authorized.
 */
async function verifyHomeworkInkRef(
  tx: any,
  scope: ArtifactScope,
  where: string,
  ref: Extract<LearnerWorkArtifactRef, { kind: "ink" }>,
): Promise<HomeworkWorkRefusal | null> {
  if (ref.artifactId !== ref.scratchPadSessionId || ref.recognitionId) return notAuthorized(where);
  const [ink] = await tx
    .select({
      id: homeworkWorkInks.id,
      tenantId: homeworkWorkInks.tenantId,
      learnerId: homeworkWorkInks.learnerId,
      sessionId: homeworkWorkInks.sessionId,
      itemNumber: homeworkWorkInks.itemNumber,
      revision: homeworkWorkInks.revision,
    })
    .from(homeworkWorkInks)
    .where(eq(homeworkWorkInks.id, ref.scratchPadSessionId))
    .limit(1);
  if (!ink || ink.learnerId !== scope.learnerId || (scope.tenantId && ink.tenantId !== scope.tenantId)) return notAuthorized(where);
  if (ink.sessionId !== scope.sessionId) return mismatch("work_artifact_session_mismatch", where);
  if (`hw-item:${ink.itemNumber}` !== scope.stepId) return mismatch("work_artifact_step_mismatch", where);
  if (ink.revision !== ref.artifactRevision) return mismatch("work_artifact_revision_mismatch", where);
  return null;
}

async function verifyInkRef(
  tx: any,
  scope: ArtifactScope,
  where: string,
  ref: Extract<LearnerWorkArtifactRef, { kind: "ink" }>,
  confirmed: boolean,
): Promise<HomeworkWorkRefusal | null> {
  if (ref.scratchPadSessionId.startsWith(HOMEWORK_INK_ID_PREFIX)) return verifyHomeworkInkRef(tx, scope, where, ref);
  const [pad] = await tx
    .select({
      id: scratchPadSessions.id,
      tenantId: scratchPadSessions.tenantId,
      learnerId: scratchPadSessions.learnerId,
      deletedAt: scratchPadSessions.deletedAt,
    })
    .from(scratchPadSessions)
    .where(eq(scratchPadSessions.id, ref.scratchPadSessionId))
    .limit(1);
  if (!pad || pad.deletedAt || pad.tenantId !== scope.tenantId || pad.learnerId !== scope.learnerId) return notAuthorized(where);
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
  const bound = links.map((link) => link.lessonSessionId).filter((id) => id.length > 0);
  if (bound.length > 0 && !bound.includes(scope.sessionId)) return mismatch("work_artifact_session_mismatch", where);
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
    if (recognition.lessonSessionId && recognition.lessonSessionId !== scope.sessionId) return mismatch("work_artifact_session_mismatch", where);
    if (recognition.lessonStepId && recognition.lessonStepId !== scope.stepId) return mismatch("work_artifact_step_mismatch", where);
    // The scratch pad keeps its own record of who confirmed a recognition.
    if (confirmed && !recognition.learnerConfirmed && !recognition.adultConfirmed) return mismatch("work_interpretation_unconfirmed", where);
  }
  return null;
}

async function verifyPhotoRef(
  tx: any,
  scope: ArtifactScope,
  where: string,
  ref: Extract<LearnerWorkArtifactRef, { kind: "photo" }>,
): Promise<HomeworkWorkRefusal | null> {
  // Only the owner column is read. The stored page itself is never loaded here.
  const [artifact] = await tx
    .select({ id: homeworkArtifacts.id, learnerId: homeworkArtifacts.learnerId })
    .from(homeworkArtifacts)
    .where(eq(homeworkArtifacts.id, ref.artifactId))
    .limit(1);
  if (!artifact || artifact.learnerId !== scope.learnerId) return notAuthorized(where);
  if (ref.assignmentId) {
    const [assignment] = await tx
      .select({ id: homeworkAssignments.id, learnerId: homeworkAssignments.learnerId, artifactId: homeworkAssignments.artifactId })
      .from(homeworkAssignments)
      .where(eq(homeworkAssignments.id, ref.assignmentId))
      .limit(1);
    if (!assignment || assignment.learnerId !== scope.learnerId) return notAuthorized(where);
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

const partConfirmed = (work: LearnerWork, where: string): boolean => {
  const part = work.parts.find((p) => p.id === where);
  return part?.kind === "artifact" && part.interpretation.status === "confirmed";
};
const refKey = (ref: LearnerWorkArtifactRef, confirmed: boolean): string => stableStringify({ ref, confirmed });

/**
 * Authorize every artifact reference in the learner's parts against the
 * store that owns it: the artifact exists, belongs to THIS learner (and
 * tenant, where the store records one) and, where the store records a
 * binding, to this session and item. A reference that was authorized when
 * the stored record was saved is not looked up again. The first refusal
 * wins and nothing is saved; a refusal never says whether another learner's
 * artifact exists. A voice reference is refused: this adapter has no
 * speech-attempt store to verify one against (not verified is not
 * authorized).
 */
export async function authorizeHomeworkWorkArtifacts(
  tx: any,
  scope: ArtifactScope,
  work: LearnerWork,
  stored: LearnerWork | null,
): Promise<HomeworkWorkRefusal | null> {
  const parts = (value: LearnerWork) => learnerWorkArtifactRefs({ parts: value.parts, stimulus: null });
  const already = new Set(stored ? parts(stored).map(({ where, ref }) => refKey(ref, partConfirmed(stored, where))) : []);
  for (const { where, ref } of parts(work)) {
    const confirmed = partConfirmed(work, where);
    if (already.has(refKey(ref, confirmed))) continue;
    if (ref.kind === "voice") return mismatch("work_artifact_kind_not_supported", where);
    const refusal = ref.kind === "ink" ? await verifyInkRef(tx, scope, where, ref, confirmed) : await verifyPhotoRef(tx, scope, where, ref);
    if (refusal) return refusal;
  }
  return null;
}

// ── saving and rebinding work ───────────────────────────────────────────────

function confirmationsFor(
  work: LearnerWork,
  stored: HomeworkWorkRecord | undefined,
  by: HomeworkActor,
  at: string,
): Record<string, HomeworkWorkConfirmation> {
  const out: Record<string, HomeworkWorkConfirmation> = {};
  for (const part of work.parts) {
    if (part.kind !== "artifact" || part.interpretation.status !== "confirmed") continue;
    const digest = sha256(stableStringify({ ref: part.ref, text: part.interpretation.text }));
    const kept = stored?.confirmations?.[part.id];
    out[part.id] = kept && kept.digest === digest ? kept : { by, at, digest };
  }
  return out;
}

/** The response is the learner's parts and view state; the stimulus is the service's. */
const sameResponse = (a: LearnerWork, b: LearnerWork): boolean =>
  stableStringify({ ...a, stimulus: null }) === stableStringify({ ...b, stimulus: null });

export interface HomeworkWorkSaveRequest {
  itemNumber: string;
  /** The question the work was written for. `questionId` is optional. */
  questionRevision: number;
  questionId?: string;
  /** The work revision this write was composed from (0 = never saved). */
  baseRevision: number;
  value: LearnerWork;
}

export type HomeworkWorkDecision =
  | { kind: "refused"; status: HomeworkWorkRefusal["status"]; body: Record<string, unknown> }
  | { kind: "replay"; body: Record<string, unknown> }
  | { kind: "write"; record: HomeworkWorkRecord; body: Record<string, unknown> };

const refused = (refusal: HomeworkWorkRefusal): HomeworkWorkDecision => ({ kind: "refused", ...refusal });
const unknownItem = (): HomeworkWorkDecision =>
  refused({ status: 422, body: { error: "Selected problem number does not exist on this assignment", code: "invalid_problem_number" } });

function staleWork(scope: WorkScope, stored: HomeworkWorkRecord | undefined, state: HomeworkRecognitionState, baseRevision: number): HomeworkWorkDecision {
  const reason = baseRevision < (stored?.revision ?? 0) ? "newer_revision_saved" : "unknown_base_revision";
  return refused({
    status: 409,
    body: {
      error: "Newer work is already saved for this question.",
      code: "stale_work_revision",
      retryable: false,
      reason,
      current: stored ? projectHomeworkWork(scope, stored, state) : null,
      receipt: stored ? homeworkWorkReceipt(scope, stored, "conflict", reason) : null,
    },
  });
}

const savedBody = (scope: WorkScope, saved: HomeworkWorkRecord, state: HomeworkRecognitionState, flags: Record<string, unknown>) => ({
  ...flags,
  workId: homeworkWorkId(scope.sessionId, saved.itemNumber),
  workRevision: saved.revision,
  savedAt: saved.savedAt,
  work: projectHomeworkWork(scope, saved, state),
  receipt: homeworkWorkReceipt(scope, saved, "draft", null),
});

/**
 * One save of the learner's work on an item, decided against the stored
 * record (the caller holds the session row lock and authorizes the artifact
 * references of a `write` before it is stored):
 *   - a binding to another question than the current one is refused
 *     (`stale_question_revision`), so late work never lands on a corrected
 *     question;
 *   - a stored record still bound to the question as it read before a
 *     correction is not written over: it is rebound first
 *     (`work_rebind_required`);
 *   - the base revision is the stored one: the next revision is written;
 *   - the base is one behind and the work is exactly what is stored: a
 *     retried save, answered as a replay and never written twice;
 *   - anything else: 409 `stale_work_revision` with the stored record. A
 *     stale writer never overwrites.
 * Nothing here scores; the receipt is `draft` or `conflict`.
 */
export function decideHomeworkWorkSave(input: {
  scope: WorkScope;
  stored: HomeworkWorkRecord | undefined;
  request: HomeworkWorkSaveRequest;
  recognition: HomeworkRecognitionState;
  by: HomeworkActor;
  now: Date;
}): HomeworkWorkDecision {
  const { scope, stored, request, recognition } = input;
  const item = recognitionItem(recognition, request.itemNumber);
  if (!item) return unknownItem();
  if (questionIsStale(item, request) || (request.value.stimulus && request.value.stimulus.revision !== item.revision)) {
    return refused(staleQuestion(recognition, item));
  }
  if (stored && !boundToCurrent(stored, item)) {
    return refused({
      status: 409,
      body: {
        error: "This question was corrected. Move your saved work to the corrected question first.",
        code: "work_rebind_required",
        retryable: false,
        current: projectHomeworkWork(scope, stored, recognition),
        question: itemRef(item),
      },
    });
  }
  const currentRevision = stored?.revision ?? 0;
  if (request.baseRevision !== currentRevision) {
    if (stored && stored.revision === request.baseRevision + 1 && sameResponse(stored.work, request.value)) {
      return { kind: "replay", body: savedBody(scope, stored, recognition, { saved: true, replayed: true }) };
    }
    return staleWork(scope, stored, recognition, request.baseRevision);
  }
  const at = input.now.toISOString();
  const work: LearnerWork = { ...request.value, stimulus: homeworkStimulus(recognition, item) };
  const saved: HomeworkWorkRecord = {
    itemNumber: item.itemNumber,
    revision: currentRevision + 1,
    savedAt: at,
    questionId: item.questionId,
    stimulusRevision: item.revision,
    stimulusDigest: item.sourceDigest,
    work,
    workDigest: sha256(canonicalLearnerWorkResponse(work)),
    confirmations: confirmationsFor(work, stored, input.by, at),
    ...(stored?.rebinds ? { rebinds: stored.rebinds } : {}),
  };
  return { kind: "write", record: saved, body: savedBody(scope, saved, recognition, { saved: true, replayed: false }) };
}

/**
 * The explicit rebind: the learner's saved work, kept through a material
 * correction, is bound to the corrected question. Only once that revision
 * is confirmed (an item of a legacy assignment, where no confirmation is
 * recorded, rebinds on the request alone). The parts are kept as they are;
 * the record takes the next work revision and the corrected question as its
 * stimulus. Repeating a rebind that already happened is a replay.
 */
export function decideHomeworkWorkRebind(input: {
  scope: WorkScope;
  stored: HomeworkWorkRecord | undefined;
  request: { itemNumber: string; questionRevision: number; questionId?: string; baseRevision: number };
  recognition: HomeworkRecognitionState;
  now: Date;
}): HomeworkWorkDecision {
  const { scope, stored, request, recognition } = input;
  const item = recognitionItem(recognition, request.itemNumber);
  if (!item) return unknownItem();
  if (!stored) return refused({ status: 404, body: { error: "No saved work for this question", code: "work_not_found" } });
  if (questionIsStale(item, request)) return refused(staleQuestion(recognition, item));
  if (boundToCurrent(stored, item)) {
    return { kind: "replay", body: savedBody(scope, stored, recognition, { rebound: true, replayed: true }) };
  }
  if (item.status === "unconfirmed") return refused(unconfirmedQuestion(recognition, item));
  if (request.baseRevision !== stored.revision) return staleWork(scope, stored, recognition, request.baseRevision);
  const at = input.now.toISOString();
  const work: LearnerWork = { ...stored.work, stimulus: homeworkStimulus(recognition, item) };
  const saved: HomeworkWorkRecord = {
    ...stored,
    revision: stored.revision + 1,
    savedAt: at,
    questionId: item.questionId,
    stimulusRevision: item.revision,
    stimulusDigest: item.sourceDigest,
    work,
    rebinds: [
      ...(stored.rebinds ?? []),
      { fromQuestionRevision: stored.stimulusRevision, toQuestionRevision: item.revision, at, workRevision: stored.revision + 1 },
    ],
  };
  return { kind: "write", record: saved, body: savedBody(scope, saved, recognition, { rebound: true, replayed: false }) };
}

/**
 * Run one save or rebind under the session row lock. `decide` sees the
 * stored record and returns the decision; a `write` is stored in the same
 * transaction. An ended session takes no more work.
 */
export async function withLockedHomeworkWork(
  db: any,
  sessionId: string,
  itemNumber: string,
  decide: (tx: any, stored: HomeworkWorkRecord | undefined) => Promise<HomeworkWorkDecision>,
): Promise<HomeworkWorkDecision> {
  return db.transaction(async (tx: any): Promise<HomeworkWorkDecision> => {
    const [locked] = await tx.select().from(homeworkSessions).where(eq(homeworkSessions.id, sessionId)).for("update");
    if (!locked) return refused({ status: 404, body: { error: "Session not found" } });
    if (locked.endedAt) {
      return refused({ status: 409, body: { error: "Homework session is already completed", code: "session_already_completed" } });
    }
    const decision = await decide(tx, homeworkWorkLedgerOf(locked.runtimeState)[itemNumber]);
    if (decision.kind === "write") {
      await tx
        .update(homeworkSessions)
        .set({ runtimeState: withWorkRecord(locked.runtimeState, decision.record) })
        .where(eq(homeworkSessions.id, sessionId));
    }
    return decision;
  });
}

/** Log fields for a save or a rebind: ids, revisions and the envelope's shape. No learner text. */
export function homeworkWorkLogFields(sessionId: string, saved: HomeworkWorkRecord): Record<string, unknown> {
  return {
    sessionId,
    itemNumber: saved.itemNumber,
    workRevision: saved.revision,
    questionRevision: saved.stimulusRevision,
    ...learnerWorkShape(saved.work),
  };
}

// ── recording a confirmation ────────────────────────────────────────────────

export interface ConfirmationSelection {
  /** Confirm every item of the assignment. */
  all?: boolean;
  items?: Array<{ itemIndex?: number; questionIndex?: number; itemNumber?: string | number }>;
  /** The page the confirming client is showing; when given it must be the assignment's own. */
  artifactId?: string | null;
}

export type ConfirmationOutcome =
  | { ok: false; status: HomeworkWorkRefusal["status"]; body: Record<string, unknown> }
  | { ok: true; body: Record<string, unknown>; confirmedItems: string[]; version: number };

/**
 * Record that the learner (or an adult acting for them) agrees with what
 * the selected items read on the assignment's CURRENT version. One
 * operation for both sources: an assignment made from a photo (bound to its
 * artifact) and one made from typed text. Runs under the assignment row
 * lock, so it is ordered against a correction: a client holding a stale
 * version is refused (`stale_version`) and never confirms a reading it did
 * not see. The first confirmation puts the assignment under the contract.
 * Confirming an item that is already confirmed as it reads now changes
 * nothing (a retry is a replay).
 *
 * `materializeVersion` supplies the version row of an upload that predates
 * version rows, so the ledger has a row to live in.
 */
export async function confirmHomeworkQuestions(
  db: any,
  input: {
    assignmentId: string;
    expectedVersion: number;
    selection: ConfirmationSelection;
    by: HomeworkActor;
    bySub: string | null;
    now: Date;
    materializeVersion: (tx: any, assignment: any) => Promise<Record<string, unknown> | null>;
  },
): Promise<ConfirmationOutcome> {
  return db.transaction(async (tx: any): Promise<ConfirmationOutcome> => {
    const [locked] = await tx.select().from(homeworkAssignments).where(eq(homeworkAssignments.id, input.assignmentId)).for("update");
    if (!locked) return { ok: false, status: 404, body: { error: "Assignment not found" } };
    if (locked.status === "CANCELLED") {
      return { ok: false, status: 409, body: { error: "Homework assignment was cancelled", code: "assignment_cancelled" } };
    }
    const currentVersion: number = locked.currentVersion ?? 1;
    if (currentVersion !== input.expectedVersion) {
      return { ok: false, status: 409, body: { error: "expectedVersion is no longer current", code: "stale_version", currentVersion } };
    }
    if (input.selection.artifactId && input.selection.artifactId !== (locked.artifactId ?? null)) {
      return { ok: false, status: 409, body: { error: "That page is not this assignment's page", code: "artifact_mismatch", artifactId: locked.artifactId ?? null } };
    }
    const questions = homeworkSourceQuestions(locked);
    const wanted = new Map<string, HomeworkSourceQuestion>();
    if (input.selection.all) for (const q of questions) wanted.set(q.itemNumber, q);
    for (const pick of input.selection.items ?? []) {
      const index = typeof pick.itemIndex === "number" ? pick.itemIndex : pick.questionIndex;
      const found =
        pick.itemNumber !== undefined && pick.itemNumber !== null
          ? questions.find((q) => q.itemNumber === String(pick.itemNumber))
          : typeof index === "number"
            ? questions[index]
            : undefined;
      if (!found) {
        return { ok: false, status: 422, body: { error: "Selected question does not exist on this assignment", code: "invalid_question_index" } };
      }
      wanted.set(found.itemNumber, found);
    }
    if (wanted.size === 0) {
      return { ok: false, status: 422, body: { error: "Nothing to confirm", code: "nothing_to_confirm" } };
    }
    const empty = [...wanted.values()].find((q) => !q.text);
    if (empty) {
      return {
        ok: false,
        status: 422,
        body: { error: "A question with no text cannot be confirmed; type what it says first", code: "question_empty", itemNumber: empty.itemNumber },
      };
    }

    const versionWhere = and(
      eq(homeworkAssignmentVersions.assignmentId, input.assignmentId),
      eq(homeworkAssignmentVersions.version, currentVersion),
    );
    let [versionRow] = await tx.select().from(homeworkAssignmentVersions).where(versionWhere).limit(1);
    if (!versionRow) {
      const values = await input.materializeVersion(tx, locked);
      if (!values) return { ok: false, status: 409, body: { error: "Assignment version is not available", code: "unknown_version", currentVersion } };
      [versionRow] = await tx.insert(homeworkAssignmentVersions).values(values).returning();
    }
    const provenance = record(versionRow.provenance);
    const prior = confirmationLedgerOf(provenance);
    const at = input.now.toISOString();
    const items: Record<string, HomeworkConfirmationRecord> = { ...(prior.items ?? {}) };
    const replayed: string[] = [];
    for (const q of wanted.values()) {
      if (items[q.itemNumber]?.digest === q.digest) {
        replayed.push(q.itemNumber);
        continue;
      }
      items[q.itemNumber] = {
        revision: prior.sources?.[q.itemNumber]?.revision ?? 1,
        digest: q.digest,
        by: input.by,
        bySub: input.bySub,
        at,
        version: currentVersion,
      };
    }
    const ledger: HomeworkConfirmationLedger = {
      contract: HOMEWORK_CONFIRMATION_CONTRACT,
      ...(prior.sources ? { sources: prior.sources } : {}),
      items,
    };
    const nextProvenance = { ...provenance, confirmation: ledger };
    if (replayed.length < wanted.size || prior.contract !== HOMEWORK_CONFIRMATION_CONTRACT) {
      await tx.update(homeworkAssignmentVersions).set({ provenance: nextProvenance }).where(versionWhere);
    }
    const intake = await boundIntakeConfirmation(tx, locked).catch(() => null);
    const state = homeworkRecognitionState({ assignment: locked, provenance: nextProvenance, intake });
    const confirmedItems = [...wanted.keys()];
    const confirmed = confirmedItems.map((itemNumber) => {
      const item = recognitionItem(state, itemNumber)!;
      return { ...itemRef(item), replayed: replayed.includes(itemNumber), confirmedBy: item.confirmedBy, confirmedAt: item.confirmedAt };
    });
    return {
      ok: true,
      version: currentVersion,
      confirmedItems,
      body: {
        assignmentId: input.assignmentId,
        assignmentVersion: currentVersion,
        artifactId: locked.artifactId ?? null,
        // One confirmed question: its identity and revision at the top level too.
        ...(confirmed.length === 1 ? { questionId: confirmed[0]!.questionId, questionRevision: confirmed[0]!.questionRevision } : {}),
        confirmed,
        confirmation: clientRecognition(state),
      },
    };
  });
}
