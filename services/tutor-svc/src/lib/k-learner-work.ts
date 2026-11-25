/**
 * learner-work/v1 runtime for kindergarten lessons (tutor-svc).
 *
 * The kindergarten answer contract (`k-lesson/1`) used to carry a choice,
 * placements or a touch trace and nothing else, so a drawing was never
 * transmitted and a voice-only step could only be skipped. The extended
 * body (`@aivo/lesson-shell` `k-lesson-work.ts`) adds artifact references,
 * a response mode, an adult observation, a deferral and an access failure.
 * This module holds the parts of that which are not routing:
 *
 *   - authorization of every artifact reference against the store that
 *     owns it (scratch-pad for ink, speech-eval-svc for voice, the
 *     kindergarten photo store, then the homework artifact store, for
 *     photo), with the same checks and the same refusal
 *     codes as learning-svc's learner-work runtime. It never reads media;
 *   - the draft ledger. A draft lives on the session row
 *     (`tutor_sessions.agent_state.kWork.drafts[stepId]`), written under the
 *     session row lock with an optimistic `baseRevision`. There is no
 *     second store;
 *   - the receipt of an attempt row or a draft. The status comes from the
 *     server's own facts through the shared classifier
 *     (`classifyLearnerWork`); nothing a client sent can raise it.
 *
 * Nothing here scores. A drawing, a recording, a symbol selection on a step
 * without a key, an observation, a deferral and an access failure are kept
 * as records with no verdict; `kRowIsUnscored` is what keeps them out of
 * the outcome record, the receipt claims and the progress feed.
 *
 * Nothing this module hands to a log line or an audit row carries a
 * reference id, a digest or learner content: `kWorkLogFields` is modes,
 * counts and statuses.
 */
import { createHash } from "node:crypto";
import { and, eq } from "drizzle-orm";
import {
  homeworkArtifacts,
  homeworkAssignmentVersions,
  homeworkAssignments,
  learners,
  scratchPadActivityLinks,
  scratchPadArtifacts,
  scratchPadRecognitionResults,
  scratchPadSessions,
  tutorKPhotos,
  type TutorKStepAnswerRow,
} from "@aivo/db";
import { resolveKPhotoConsent, type KPhotoConsentDecision } from "./k-photo.js";
import { callInternalService, hasInternalServiceToken } from "@aivo/security";
import {
  K_LESSON_WORK_CONTRACT,
  LEARNER_WORK_CONTRACT_VERSION,
  canonicalLearnerWorkResponse,
  classifyLearnerWork,
  kDispositionOf,
  kLearnerWorkValue,
  kStepWorkReceiptSchema,
  learnerWorkShape,
  stableStringify,
  type KObservationLevel,
  type KResponseMode,
  type KReviewState,
  type KStepWorkReceipt,
  type LearnerWork,
  type LearnerWorkArtifactRef,
  type LearnerWorkCaptureDeniedReason,
  type LearnerWorkCaptureMode,
  type LearnerWorkDisposition,
  type LearnerWorkInterpretation,
  type LearnerWorkLink,
  type LearnerWorkStatus,
  type LearnerWorkVerdictFacts,
} from "@aivo/lesson-shell/client";

const sha256Hex = (text: string): string => createHash("sha256").update(text, "utf8").digest("hex");

/** The learner, session, step and task version a record is bound to. */
export interface KWorkContext {
  sessionId: string;
  tenantId: string;
  learnerId: string;
  stepId: string;
  taskId: string;
  /** The K task version (the plan version the step was served from). */
  taskVersion: number;
}

/** A typed refusal: nothing was saved. */
export interface KWorkRefusal {
  status: 400 | 403 | 409 | 422 | 503;
  body: Record<string, unknown>;
}

/* ------------------------ Artifact authorization ------------------------- */

/** The part of a recorded speech attempt this runtime reads. Never the transcript. */
export interface KSpeechAttempt {
  attemptId: string;
  binding: { learnerId: string; sessionId: string; stepId: string };
  receipt: { digest: string };
}

export type KSpeechLookup = { ok: true; attempt: KSpeechAttempt } | { ok: false; code: "speech_eval_unavailable" | "attempt_not_found" };

export interface KSpeechEvalClient {
  getAttempt(input: { attemptId: string; tenantId: string }): Promise<KSpeechLookup>;
}

const isRecord = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function parseSpeechAttempt(json: unknown): KSpeechAttempt {
  if (!isRecord(json) || typeof json.attemptId !== "string" || !isRecord(json.binding) || !isRecord(json.receipt)) throw new Error("attempt");
  const { learnerId, sessionId, stepId } = json.binding;
  if (typeof learnerId !== "string" || typeof sessionId !== "string" || typeof stepId !== "string") throw new Error("binding");
  if (typeof json.receipt.digest !== "string") throw new Error("receipt");
  return { attemptId: json.attemptId, binding: { learnerId, sessionId, stepId }, receipt: { digest: json.receipt.digest } };
}

const SPEECH_LOOKUP_TIMEOUT_MS = 5_000;

/**
 * speech-eval-svc's internal attempt lookup (the read learning-svc verifies
 * a speech receipt with), called as tutor-svc. Never throws. An unconfigured
 * or unreachable service is `speech_eval_unavailable`: not verified is not
 * authorized.
 */
export function httpKSpeechEvalClient(options: { fetchImpl?: typeof fetch; env?: Record<string, string | undefined> } = {}): KSpeechEvalClient {
  return {
    async getAttempt(input) {
      const base = ((options.env ?? process.env).SPEECH_EVAL_SVC_URL ?? "").trim().replace(/\/+$/, "");
      if (!base || !hasInternalServiceToken()) return { ok: false, code: "speech_eval_unavailable" };
      const res = await callInternalService<KSpeechAttempt>({
        url: `${base}/api/speech-eval/internal/attempts/${encodeURIComponent(input.attemptId)}`,
        method: "GET",
        serviceName: "tutor-svc",
        audience: "speech-eval-svc",
        tenantId: input.tenantId,
        timeoutMs: SPEECH_LOOKUP_TIMEOUT_MS,
        retries: 1,
        parse: parseSpeechAttempt,
        fetchImpl: options.fetchImpl,
      });
      if (res.ok) return { ok: true, attempt: res.data };
      // An attempt of another tenant is answered like one that does not exist.
      if (res.status === 404 || (res.status === 403 && (res.bodyExcerpt ?? "").includes("tenant_scope_mismatch"))) {
        return { ok: false, code: "attempt_not_found" };
      }
      return { ok: false, code: "speech_eval_unavailable" };
    },
  };
}

const notAuthorized = (): KWorkRefusal => ({
  status: 403,
  // One answer for "no such artifact" and "another learner's artifact".
  body: { error: "work_artifact_not_authorized", retryable: false },
});
const mismatch = (error: string): KWorkRefusal => ({ status: 409, body: { error, retryable: false } });

async function verifyInkRef(db: any, ctx: KWorkContext, ref: Extract<LearnerWorkArtifactRef, { kind: "ink" }>, confirmed: boolean): Promise<KWorkRefusal | null> {
  const [pad] = await db
    .select({ id: scratchPadSessions.id, tenantId: scratchPadSessions.tenantId, learnerId: scratchPadSessions.learnerId, deletedAt: scratchPadSessions.deletedAt })
    .from(scratchPadSessions)
    .where(eq(scratchPadSessions.id, ref.scratchPadSessionId))
    .limit(1);
  // A pad the scratch-pad store has deleted is withdrawn: its artifacts are no longer the learner's to hand in.
  if (!pad || pad.deletedAt || pad.tenantId !== ctx.tenantId || pad.learnerId !== ctx.learnerId) return notAuthorized();
  const [artifact] = await db
    .select({ id: scratchPadArtifacts.id, artifactRevision: scratchPadArtifacts.artifactRevision })
    .from(scratchPadArtifacts)
    .where(and(eq(scratchPadArtifacts.id, ref.artifactId), eq(scratchPadArtifacts.sessionId, pad.id)))
    .limit(1);
  if (!artifact) return notAuthorized();
  if (artifact.artifactRevision !== ref.artifactRevision) return mismatch("work_artifact_revision_mismatch");
  const links: Array<{ lessonSessionId: string }> = await db
    .select({ lessonSessionId: scratchPadActivityLinks.lessonSessionId })
    .from(scratchPadActivityLinks)
    .where(eq(scratchPadActivityLinks.sessionId, pad.id));
  const boundSessions = links.map((link) => link.lessonSessionId).filter((id) => id.length > 0);
  if (boundSessions.length > 0 && !boundSessions.includes(ctx.sessionId)) return mismatch("work_artifact_session_mismatch");
  if (ref.recognitionId) {
    const [recognition] = await db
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
    if (!recognition) return notAuthorized();
    if (recognition.artifactRevision !== ref.artifactRevision) return mismatch("work_artifact_revision_mismatch");
    if (recognition.lessonSessionId && recognition.lessonSessionId !== ctx.sessionId) return mismatch("work_artifact_session_mismatch");
    if (recognition.lessonStepId && recognition.lessonStepId !== ctx.stepId) return mismatch("work_artifact_step_mismatch");
    // The scratch pad keeps its own record of who confirmed a recognition.
    // A record may not call it confirmed while that record says nobody did.
    if (confirmed && !recognition.learnerConfirmed && !recognition.adultConfirmed) return mismatch("work_interpretation_unconfirmed");
  }
  return null;
}

async function verifyVoiceRef(client: KSpeechEvalClient, ctx: KWorkContext, ref: Extract<LearnerWorkArtifactRef, { kind: "voice" }>): Promise<KWorkRefusal | null> {
  let lookup: KSpeechLookup;
  try {
    lookup = await client.getAttempt({ attemptId: ref.attemptId, tenantId: ctx.tenantId });
  } catch {
    lookup = { ok: false, code: "speech_eval_unavailable" };
  }
  if (!lookup.ok) {
    if (lookup.code === "attempt_not_found") return notAuthorized();
    // Not verified is not authorized: nothing is saved, and the client keeps its copy and retries.
    return { status: 503, body: { error: "work_artifact_verification_unavailable", retryable: true } };
  }
  const attempt = lookup.attempt;
  if (attempt.attemptId !== ref.attemptId || attempt.binding.learnerId !== ctx.learnerId) return notAuthorized();
  if (attempt.binding.sessionId !== ctx.sessionId) return mismatch("work_artifact_session_mismatch");
  if (attempt.binding.stepId !== ctx.stepId) return mismatch("work_artifact_step_mismatch");
  if (attempt.receipt.digest !== ref.digest) return mismatch("work_artifact_digest_mismatch");
  return null;
}

/**
 * A kindergarten photo (tutor_k_photos, R15 / R6): this learner's, in this
 * tenant, captured on this session and step, not deleted, not past its
 * retention, and the guardian's `k_photo_capture` consent still in effect.
 * Null when the id is not a kindergarten photo (the homework store is asked).
 */
async function verifyKPhotoRef(db: any, ctx: KWorkContext, ref: Extract<LearnerWorkArtifactRef, { kind: "photo" }>): Promise<KWorkRefusal | null | "not_k_photo"> {
  const [photo] = await db
    .select({
      tenantId: tutorKPhotos.tenantId,
      learnerId: tutorKPhotos.learnerId,
      sessionId: tutorKPhotos.sessionId,
      stepId: tutorKPhotos.stepId,
      deletedAt: tutorKPhotos.deletedAt,
      expiresAt: tutorKPhotos.expiresAt,
    })
    .from(tutorKPhotos)
    .where(eq(tutorKPhotos.id, ref.artifactId))
    .limit(1);
  if (!photo) return "not_k_photo";
  // A deleted or expired photo is withdrawn: it is no longer the learner's to hand in.
  if (photo.tenantId !== ctx.tenantId || photo.learnerId !== ctx.learnerId || photo.deletedAt || new Date(photo.expiresAt).getTime() <= Date.now()) {
    return notAuthorized();
  }
  if (ref.assignmentId !== undefined || ref.assignmentVersion !== undefined) return mismatch("work_artifact_version_mismatch");
  if (photo.sessionId !== ctx.sessionId) return mismatch("work_artifact_session_mismatch");
  if (photo.stepId !== ctx.stepId) return mismatch("work_artifact_step_mismatch");
  const [learner] = await db.select({ userId: learners.userId }).from(learners).where(eq(learners.id, ctx.learnerId)).limit(1);
  let consent: KPhotoConsentDecision;
  try {
    consent = await resolveKPhotoConsent(db, { tenantId: ctx.tenantId, subjects: [ctx.learnerId, learner?.userId ?? ""] });
  } catch {
    return { status: 503, body: { error: "photo_consent_unavailable", retryable: true } };
  }
  if (!consent.granted) return { status: 403, body: { error: "photo_consent_required", reason: consent.reason, retryable: false } };
  return null;
}

async function verifyPhotoRef(db: any, ctx: KWorkContext, ref: Extract<LearnerWorkArtifactRef, { kind: "photo" }>): Promise<KWorkRefusal | null> {
  const kPhoto = await verifyKPhotoRef(db, ctx, ref);
  if (kPhoto !== "not_k_photo") return kPhoto;
  // Only the owner column is read. The stored page itself is never loaded here.
  const [artifact] = await db
    .select({ id: homeworkArtifacts.id, learnerId: homeworkArtifacts.learnerId })
    .from(homeworkArtifacts)
    .where(eq(homeworkArtifacts.id, ref.artifactId))
    .limit(1);
  if (!artifact || artifact.learnerId !== ctx.learnerId) return notAuthorized();
  if (ref.assignmentId) {
    const [assignment] = await db
      .select({ id: homeworkAssignments.id, learnerId: homeworkAssignments.learnerId, artifactId: homeworkAssignments.artifactId })
      .from(homeworkAssignments)
      .where(eq(homeworkAssignments.id, ref.assignmentId))
      .limit(1);
    if (!assignment || assignment.learnerId !== ctx.learnerId) return notAuthorized();
    if (ref.assignmentVersion !== undefined) {
      const [version] = await db
        .select({ artifactId: homeworkAssignmentVersions.artifactId })
        .from(homeworkAssignmentVersions)
        .where(and(eq(homeworkAssignmentVersions.assignmentId, assignment.id), eq(homeworkAssignmentVersions.version, ref.assignmentVersion)))
        .limit(1);
      if (!version || version.artifactId !== artifact.id) return mismatch("work_artifact_version_mismatch");
    } else if (assignment.artifactId !== artifact.id) {
      return mismatch("work_artifact_version_mismatch");
    }
  } else if (ref.assignmentVersion !== undefined) {
    return mismatch("work_artifact_version_mismatch");
  }
  return null;
}

/**
 * Authorize one artifact reference against the store that owns it: the
 * artifact exists, belongs to THIS learner (and tenant, where the store
 * records one), and is bound to this session and step where the store
 * records a binding. Looked up on every save and every submission, so an
 * artifact its store has withdrawn since is refused. A refusal never says
 * whether another learner's artifact exists.
 */
export async function authorizeKArtifactRef(
  db: any,
  ctx: KWorkContext,
  ref: LearnerWorkArtifactRef,
  options: { confirmed: boolean; speechClient: KSpeechEvalClient },
): Promise<KWorkRefusal | null> {
  if (ref.kind === "ink") return verifyInkRef(db, ctx, ref, options.confirmed);
  if (ref.kind === "voice") return verifyVoiceRef(options.speechClient, ctx, ref);
  return verifyPhotoRef(db, ctx, ref);
}

/* ------------------------------ Saved work -------------------------------- */

/** The work of one extended answer or draft, as it is stored. References and ids only. */
export interface KSavedWork {
  responseMode: KResponseMode;
  choiceId?: string | null;
  placements?: Record<string, string>;
  touchTrace?: Array<{ targetId: string; at: number }>;
  symbolIds?: string[];
  artifactRef?: LearnerWorkArtifactRef;
  interpretation?: LearnerWorkInterpretation;
  observation?: { level: KObservationLevel; observedByRole: string };
  captureDenied?: { mode: LearnerWorkCaptureMode; reason: LearnerWorkCaptureDeniedReason };
}

const sortedPlacements = (placements: Record<string, string> | undefined) =>
  placements ? Object.fromEntries(Object.entries(placements).sort(([a], [b]) => (a < b ? -1 : a > b ? 1 : 0))) : null;

/**
 * SHA-256 of the canonical text of an extended response: the original
 * fields, the mode, the learner-work envelope and the observation. The
 * attempt key is bound to it, so a retry digests identically and a reuse of
 * the key with other work is refused.
 */
export function kWorkDigest(work: KSavedWork): string {
  const value = kLearnerWorkValue(work);
  return sha256Hex(
    stableStringify({
      choiceId: work.choiceId ?? null,
      placements: sortedPlacements(work.placements),
      touchTrace: work.touchTrace ?? null,
      responseMode: work.responseMode,
      work: value ? canonicalLearnerWorkResponse(value) : null,
      observation: work.observation?.level ?? null,
    }),
  );
}

/** Log fields for a save or a submission: modes, counts and the status. No reference id, no digest, no learner content. */
export function kWorkLogFields(ctx: Pick<KWorkContext, "sessionId" | "stepId">, work: KSavedWork, status: LearnerWorkStatus): Record<string, unknown> {
  const value = kLearnerWorkValue(work);
  return {
    ...(value ? learnerWorkShape(value) : { partCount: 0 }),
    sessionId: ctx.sessionId,
    stepId: ctx.stepId,
    responseMode: work.responseMode,
    status,
  };
}

/* --------------------------------- Drafts -------------------------------- */

/**
 * One step's saved draft. `work` is absent once the draft was withdrawn or
 * handed in: the record then only keeps the revision, so revisions on a
 * step never go backwards and a stale writer is refused.
 */
export interface KDraftRecord {
  revision: number;
  savedAt: string;
  taskId: string;
  taskVersion: number;
  work?: KSavedWork;
  /** `sha256:<hex>` of the saved work. */
  workDigest?: string;
  closed?: { reason: "withdrawn" | "submitted"; at: string };
}

export interface KWorkLedger {
  contractVersion: typeof LEARNER_WORK_CONTRACT_VERSION;
  drafts: Record<string, KDraftRecord>;
}

/** The draft ledger of a session's `agent_state` (empty for a session that never saved one). */
export function kWorkLedgerOf(agentState: unknown): KWorkLedger {
  const raw = isRecord(agentState) && isRecord(agentState.kWork) ? agentState.kWork : null;
  const drafts = raw && isRecord(raw.drafts) ? (raw.drafts as Record<string, KDraftRecord>) : {};
  return { contractVersion: LEARNER_WORK_CONTRACT_VERSION, drafts: { ...drafts } };
}

/** `agent_state` with the ledger written back; every other key is kept. */
export function withKWorkLedger(agentState: unknown, ledger: KWorkLedger): Record<string, unknown> {
  return { ...(isRecord(agentState) ? agentState : {}), kWork: ledger };
}

const artifactOf = (work: KSavedWork | undefined): KStepWorkReceipt["artifact"] =>
  work?.artifactRef ? { kind: work.artifactRef.kind, interpretation: work.interpretation?.status ?? "unconfirmed" } : null;

/** The receipt of a saved draft: `draft`, or `conflict` when it is not what is served now. Never counts. */
export function kDraftReceipt(
  ctx: Pick<KWorkContext, "sessionId" | "stepId">,
  record: KDraftRecord,
  status: "draft" | "conflict",
  reasonCode: string | null,
  revisedFrom: LearnerWorkLink | null,
): KStepWorkReceipt {
  return {
    contract: K_LESSON_WORK_CONTRACT,
    work: {
      contractVersion: LEARNER_WORK_CONTRACT_VERSION,
      status,
      lessonSessionId: ctx.sessionId,
      stepId: ctx.stepId,
      binding: { itemKey: record.taskId, itemVersion: record.taskVersion, planVersion: record.taskVersion },
      revision: record.revision,
      workDigest: record.workDigest ?? null,
      stimulus: null,
      attemptKey: null,
      revisedFrom,
      countsTowardMastery: false,
      reasonCode,
      recordedAt: record.savedAt,
    },
    attemptNo: null,
    responseMode: record.work?.responseMode ?? null,
    disposition: record.work ? kDispositionOf(record.work.responseMode) : "response",
    artifact: artifactOf(record.work),
    observation: record.work?.observation ?? null,
    captureDenied: record.work?.captureDenied ?? null,
    review: "none",
    retryAvailable: true,
  };
}

export interface KDraftSaveResult {
  status: 200 | 409;
  body: Record<string, unknown>;
  /** The record to write; absent on a replay or a refusal. */
  record?: KDraftRecord;
}

const sameDraft = (stored: KDraftRecord, input: { taskId: string; taskVersion: number; work: KSavedWork | null }): boolean =>
  stored.taskId === input.taskId &&
  stored.taskVersion === input.taskVersion &&
  stableStringify(stored.work ?? null) === stableStringify(input.work);

/**
 * One draft save or withdrawal (`work: null`), decided against the stored
 * record under the session row lock:
 *   - the base revision is the stored one: the next revision is written;
 *   - the base is one behind and the content is exactly what is stored: a
 *     retried save, answered as a replay and never written twice;
 *   - anything else: 409 `draft_conflict` with the stored record. Stored
 *     work is never overwritten by a stale writer.
 * Nothing here scores, and the receipt is always `draft` or `conflict`.
 */
export function decideKDraftSave(
  ctx: KWorkContext,
  input: { stored: KDraftRecord | undefined; baseRevision: number; work: KSavedWork | null; revisedFrom: LearnerWorkLink | null; now: Date },
): KDraftSaveResult {
  const { stored } = input;
  const currentRevision = stored?.revision ?? 0;
  const next = { taskId: ctx.taskId, taskVersion: ctx.taskVersion, work: input.work };
  if (input.baseRevision !== currentRevision) {
    if (stored && stored.revision === input.baseRevision + 1 && sameDraft(stored, next)) {
      return {
        status: 200,
        body: { saved: true, replayed: true, revision: stored.revision, savedAt: stored.savedAt, receipt: stored.work ? kDraftReceipt(ctx, stored, "draft", null, input.revisedFrom) : null },
      };
    }
    const reason = input.baseRevision < currentRevision ? "newer_revision_saved" : "unknown_base_revision";
    return {
      status: 409,
      body: {
        error: "draft_conflict",
        retryable: false,
        reasonCode: reason,
        current: stored ? draftView(stored) : null,
        receipt: stored?.work ? kDraftReceipt(ctx, stored, "conflict", reason, input.revisedFrom) : null,
      },
    };
  }
  const at = input.now.toISOString();
  const record: KDraftRecord = input.work
    ? { revision: currentRevision + 1, savedAt: at, taskId: ctx.taskId, taskVersion: ctx.taskVersion, work: input.work, workDigest: `sha256:${kWorkDigest(input.work)}` }
    : { revision: currentRevision + 1, savedAt: at, taskId: ctx.taskId, taskVersion: ctx.taskVersion, closed: { reason: "withdrawn", at } };
  return {
    status: 200,
    body: {
      saved: true,
      replayed: false,
      revision: record.revision,
      savedAt: record.savedAt,
      receipt: record.work ? kDraftReceipt(ctx, record, "draft", null, input.revisedFrom) : null,
    },
    record,
  };
}

/** A draft as a client reads it back: the saved work, or only the revision once it was withdrawn or handed in. */
export function draftView(record: KDraftRecord): Record<string, unknown> {
  return {
    revision: record.revision,
    savedAt: record.savedAt,
    taskId: record.taskId,
    taskVersion: record.taskVersion,
    work: record.work ?? null,
    ...(record.closed ? { closed: record.closed.reason } : {}),
  };
}

/* -------------------------------- Attempts ------------------------------- */

/** What an extended attempt row keeps beside the original response fields (`response.work`). */
export interface KStoredWork {
  contractVersion: typeof LEARNER_WORK_CONTRACT_VERSION;
  attemptKey: string;
  responseMode: KResponseMode;
  /** False for every record the service gave no verdict on. */
  scored: boolean;
  /** The draft revision the answer was composed from (0 = none). */
  draftRevision: number;
  /** The learner-work envelope (an artifact reference, a symbol selection, a denied capture); null for a scored mode. */
  value: LearnerWork | null;
  observation: { level: KObservationLevel; observedByRole: string } | null;
  /** The answer route's `result` and `nextStepId` for this attempt, so a retry replays them. */
  wireResult: string;
  nextStepId: string | null;
  receipt: KStepWorkReceipt;
}

export function kStoredWorkOf(row: Pick<TutorKStepAnswerRow, "response">): KStoredWork | null {
  const work = isRecord(row.response) ? row.response.work : null;
  if (!isRecord(work) || work.contractVersion !== LEARNER_WORK_CONTRACT_VERSION || typeof work.attemptKey !== "string") return null;
  return work as unknown as KStoredWork;
}

/**
 * A record the service gave no verdict on (kept work, an observation, a
 * deferral, an access failure). Such a row is also stored with
 * `result = 'skipped'`, which every reader already treats as unanswered;
 * this is the second check, on the record itself.
 */
export function kRowIsUnscored(row: Pick<TutorKStepAnswerRow, "response">): boolean {
  const work = kStoredWorkOf(row);
  return work !== null && work.scored !== true;
}

const INDEPENDENT_PHASES: ReadonlySet<string> = new Set(["independent_practice", "transfer"]);

/** The server's own facts about one kindergarten record. */
export interface KAttemptFacts {
  phase: string;
  interaction: string;
  /** The stored verdict (`skipped` for every record without one). */
  result: string;
  /** Guided phase, or a reteach already served for the skill in this session. */
  supported: boolean;
  /** Earlier scored misses on this step in this session. */
  priorMisses: number;
  disposition: LearnerWorkDisposition;
  /** Kept work with no verdict: an artifact reference or a symbol selection. */
  keptUnscored: boolean;
  observation: KObservationLevel | null;
  /** An adult rubric review of this answer was queued. */
  reviewQueued: boolean;
}

/**
 * The receipt status of one record, through the shared classifier. It can
 * only narrow a claim:
 *   - a deferral, an access failure, kept work without a verdict and a
 *     "not observed" are never a success and never count;
 *   - an adult observation is `supported` and never counts;
 *   - a summative is `submitted` with `adult_review_pending`: the learner's
 *     own answer is never shown as right or wrong and never counts here;
 *   - a correct answer counts only on an unsupported independent-practice
 *     or transfer step (what the progress feed counts as independent); a
 *     correct retry after a miss on the same step is `supported`.
 */
export function classifyKAttempt(facts: KAttemptFacts): { status: Exclude<LearnerWorkStatus, "draft" | "conflict">; countsTowardMastery: boolean; reasonCode: string | null } {
  const base: Omit<LearnerWorkVerdictFacts, "result" | "disposition"> = { masteryDelta: 0, hintsUsed: 0, priorAttempts: 0, answerExposed: false, practiceOnly: false };
  const classify = (extra: Partial<LearnerWorkVerdictFacts> & Pick<LearnerWorkVerdictFacts, "result">) =>
    classifyLearnerWork({ ...base, disposition: facts.disposition, countsTowardMastery: false, ...extra });
  if (facts.disposition !== "response") return classify({ result: "recorded" });
  if (facts.observation === "not_observed") return classify({ result: "recorded", validity: "unscored", reasonCode: "not_observed" });
  if (facts.observation) return classify({ result: "support", reasonCode: "assisted_observation" });
  if (facts.keptUnscored || facts.interaction === "draw") return classify({ result: "recorded", validity: "unscored" });
  if (facts.result === "skipped") return classifyLearnerWork({ ...base, disposition: "skipped", result: "recorded" });
  if (facts.interaction === "narration" || facts.phase === "instruction") return classify({ result: "accepted" });
  if (facts.reviewQueued) return classify({ result: "recorded", reasonCode: "adult_review_pending" });
  if (facts.result !== "correct") return classify({ result: "incorrect", reasonCode: facts.phase === "guided_practice" ? "guided_practice" : null });
  if (facts.phase === "guided_practice") return classify({ result: "correct", practice: "guided" });
  if (facts.supported) return classify({ result: "correct", practice: "guided", reasonCode: "reteach_served" });
  if (!INDEPENDENT_PHASES.has(facts.phase)) return classify({ result: "correct", practiceOnly: true });
  return classify({ result: "correct", countsTowardMastery: true, priorAttempts: facts.priorMisses });
}

const reviewOf = (facts: KAttemptFacts): KReviewState => {
  if (facts.disposition !== "response" || facts.observation) return "none";
  if (facts.keptUnscored) return "available";
  return facts.reviewQueued ? "pending" : "none";
};

/** The receipt of one attempt row, from the server's facts. */
export function kAttemptReceipt(input: {
  ctx: KWorkContext;
  attemptKey: string;
  attemptNo: number;
  /** SHA-256 hex of the response. */
  digest: string;
  draftRevision: number;
  revisedFrom: LearnerWorkLink | null;
  responseMode: KResponseMode | null;
  facts: KAttemptFacts;
  work: KSavedWork | null;
  recordedAt: Date;
}): KStepWorkReceipt {
  const verdict = classifyKAttempt(input.facts);
  return {
    contract: K_LESSON_WORK_CONTRACT,
    work: {
      contractVersion: LEARNER_WORK_CONTRACT_VERSION,
      status: verdict.status,
      lessonSessionId: input.ctx.sessionId,
      stepId: input.ctx.stepId,
      binding: { itemKey: input.ctx.taskId, itemVersion: input.ctx.taskVersion, planVersion: input.ctx.taskVersion },
      revision: input.draftRevision,
      workDigest: `sha256:${input.digest}`,
      stimulus: null,
      attemptKey: input.attemptKey,
      revisedFrom: input.revisedFrom,
      countsTowardMastery: verdict.countsTowardMastery,
      reasonCode: verdict.reasonCode,
      recordedAt: input.recordedAt.toISOString(),
    },
    attemptNo: input.attemptNo,
    responseMode: input.responseMode,
    disposition: input.facts.disposition,
    artifact: artifactOf(input.work ?? undefined),
    observation: input.work?.observation ?? null,
    captureDenied: input.work?.captureDenied ?? null,
    review: reviewOf(input.facts),
    retryAvailable: input.facts.disposition !== "response",
  };
}

/** The key an attempt row is known by: its attempt key, or its outcome receipt key when it was made without one. */
export const kAttemptKeyOf = (row: Pick<TutorKStepAnswerRow, "id" | "response">): string => kStoredWorkOf(row)?.attemptKey ?? `k_step:${row.id}`;

/** A link to an attempt row, for the record that revises it. Identifiers only. */
export function kLinkTo(row: Pick<TutorKStepAnswerRow, "id" | "response" | "responseDigest"> | undefined): LearnerWorkLink | null {
  if (!row) return null;
  return { attemptKey: kAttemptKeyOf(row), revision: kStoredWorkOf(row)?.draftRevision ?? 0, workDigest: `sha256:${row.responseDigest}` };
}

const NO_REVIEWS: ReadonlySet<string> = new Set();

const isScoredMiss = (row: TutorKStepAnswerRow): boolean => !kRowIsUnscored(row) && (row.result === "incorrect" || row.result === "support") && row.interaction !== "draw";

/**
 * The receipt of a stored attempt row. An extended row answers with the
 * receipt that was recorded with it. A row written with the original body
 * (and every row from before this contract) has none, so its receipt is
 * derived from the row's own columns: the same classification, nothing
 * re-scored. `rows` are the session's rows, oldest first.
 *
 * `reviewed` holds the ids of the rows an adult has reviewed (R15:
 * tutor_k_artifact_reviews). A kept artifact's `review: "available"` then
 * reads `"reviewed"`; nothing else about the receipt changes, and a review
 * never adds credit.
 */
export function kReceiptOfRow(row: TutorKStepAnswerRow, rows: TutorKStepAnswerRow[], reviewed: ReadonlySet<string> = NO_REVIEWS): KStepWorkReceipt {
  const stored = kStoredWorkOf(row);
  if (stored) {
    const parsed = kStepWorkReceiptSchema.safeParse(stored.receipt);
    if (parsed.success) {
      const receipt = parsed.data;
      return receipt.review === "available" && receipt.artifact && reviewed.has(row.id) ? { ...receipt, review: "reviewed" } : receipt;
    }
  }
  const earlier = rows.filter((r) => r.stepId === row.stepId && r.attemptNo < row.attemptNo).sort((a, b) => a.attemptNo - b.attemptNo);
  const scored = row.result !== "skipped" && row.interaction !== "draw" && row.interaction !== "narration";
  return kAttemptReceipt({
    ctx: { sessionId: row.sessionId, tenantId: row.tenantId, learnerId: row.learnerId, stepId: row.stepId, taskId: row.activityId, taskVersion: row.planVersion },
    attemptKey: kAttemptKeyOf(row),
    attemptNo: row.attemptNo,
    digest: row.responseDigest,
    draftRevision: 0,
    revisedFrom: kLinkTo(earlier[earlier.length - 1]),
    responseMode: null,
    facts: {
      phase: row.phase,
      interaction: row.interaction,
      result: row.result,
      supported: row.supported,
      priorMisses: earlier.filter(isScoredMiss).length,
      disposition: row.result === "skipped" ? "skipped" : "response",
      keptUnscored: false,
      observation: null,
      // The answer route queues the adult rubric review for every scored summative answer.
      reviewQueued: row.phase === "summative" && scored,
    },
    work: null,
    recordedAt: new Date(row.answeredAt),
  });
}

/** Earlier scored misses on a step, for the attempt about to be written. */
export function kPriorMisses(rows: TutorKStepAnswerRow[], stepId: string): number {
  return rows.filter((r) => r.stepId === stepId && isScoredMiss(r)).length;
}
