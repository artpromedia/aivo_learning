/**
 * Server-authoritative adaptive baseline run-loop (the wiring the audit's §6
 * requires). Unlike the legacy `/api/assessments/adaptive-baseline/*` handlers
 * — which accepted the item `bank` from the client and returned full items —
 * these endpoints:
 *
 *   - load the item pool from the SERVER (`@aivo/item-bank` via
 *     `buildBaselineSnapshot`); the client never sends a bank;
 *   - persist an immutable bank snapshot ref on the session and re-verify it
 *     on every request (`verifySnapshot`);
 *   - return ONLY render-safe items (no difficulty / discrimination / skill or
 *     subject tags / answer key);
 *   - score each response server-side against the held key — the client sends a
 *     raw choice, never a `correct` flag;
 *   - reject unknown / stale / unserved / duplicate responses and cross-learner
 *     access.
 *
 *   POST /api/baseline/:learnerId/start
 *   POST /api/baseline/:learnerId/respond
 *   POST /api/baseline/:learnerId/finalize
 *   POST /api/baseline/:learnerId/pause
 *   GET  /api/baseline/:learnerId/finalization
 *
 * Every run WRITE (start / resume / respond / pause / finalize):
 *   - is decided by the caller's CURRENT assessment capability
 *     (lib/baseline-run-authority.ts) — seeing a learner is not permission to
 *     be measured in their place, and who sent each answer is recorded;
 *   - rechecks effective guardian consent inside its transaction, serialized
 *     against a withdrawal (services/baseline-run-state.ts); a refused write
 *     parks the run with every response preserved;
 *   - moves ONE authoritative run through the durable state machine
 *     in_progress → awaiting_finalization → completed, guarded by an optimistic
 *     state version. /start returns the learner's exact unfinished run and
 *     never opens a second one.
 */
import { PrelearnerError, type Scope } from "@aivo/prelearner/domain";
import { mayUseScopedRun, preparationStart, type PreparedStart } from "../services/prelearner-store.js";
import type { Actor } from "../services/prelearner-authority.js";
import { scopePreparationPolicy } from "../services/prelearner-policy.js";
import { FastifyInstance } from "fastify";
import {
  learners,
  learnerProfiles,
  adaptiveBaselineSessions,
  accessBarrierEvents,
  enqueueAdaptiveEvent,
  teacherAssessments,
} from "@aivo/db";
import { ACCESS_BARRIER_KINDS, TUTOR_SUBJECTS } from "@aivo/aivo-intelligence-contracts";
import { normalizeResponseTimeMs, SKIP_STREAK_STOP, trailingSkipStreak, type BaselineState } from "@aivo/adaptive-baseline";
import { canonicalSubjectKey } from "@aivo/scoring";
import {
  ACADEMIC_PLACEMENT_SUBJECT_KEYS,
  derivePlacementStatusAndReason,
  placementDetailsFromCoverage,
} from "../services/curriculum-alignment.js";
import { EVENTS, type BaselineLifecyclePayload } from "@aivo/events";
import { randomUUID } from "node:crypto";
import {
  loadBaselineReadiness,
  persistReadinessSnapshot,
  BASELINE_PREREQ_ERROR,
  BRAIN_READINESS_RECHECK_PATH,
  READINESS_BLOCKER_CODES,
} from "../services/baseline-readiness.js";
import { resolveEnterpriseFlags } from "@aivo/feature-flags";
import { verifyJWT } from "@aivo/security";
import { and, desc, eq, isNotNull, sql } from "drizzle-orm";
import { emitAssessmentAudit } from "../lib/audit.js";
import { canAccessLearner } from "../lib/learner-access.js";
import {
  resolveBaselineRunAuthority,
  sendRunAuthorityDenied,
} from "../lib/baseline-run-authority.js";
import {
  BASELINE_AWAITING_FINALIZATION,
  BASELINE_STATE_CONFLICT,
  BaselineStateConflictError,
  GuardianConsentNotEffectiveError,
  assertConsentForCollection,
  consentRequiredBody,
  findUnfinishedSession,
  normalizeLegacyUnfinalized,
  parkForConsent,
  readFinalizationStatus,
  selectStatusSession,
} from "../services/baseline-run-state.js";
import { PROFILE_READ_CACHE_CONTROL, authorizeRawProfileRead } from "../lib/profile-read-authorization.js";
import { resolveBaselineSnapshot, sessionSnapshotParams } from "../services/baseline-bank-provider.js";
import {
  applyPlacementLanguage,
  decidePlacementLanguage,
  measuredInLanguageBySubject,
  placementLanguageResult,
  type PlacementLanguagePin,
} from "../services/placement-language.js";
import { resolveLearnerInstructionLanguage } from "../services/learner-instruction-language.js";
import { measuredInLanguageOf } from "../services/measured-in-language.js";
import {
  makeSnapshot,
  resolveItem,
  subjectBankVersionsOf,
  uncalibratedItemCount,
  type BankSnapshot,
  type RenderSafeItem,
  type ScoredBankItem,
} from "../services/baseline-bank.js";
import {
  baselineItemMode,
  evaluateScoredPoolPersonalization,
} from "../services/baseline-item-mode.js";
import {
  BASELINE_ITEM_UNAVAILABLE,
  BaselineItemGenerationUnavailableError,
  applyReadAloudSuppression,
  freezeAndServeInstance,
  hashPayload,
  isObservationalLearner,
  prepareItemServing,
  presentationAccessPlan,
  type PreparedServing,
} from "../services/baseline-item-presenter.js";
import {
  constructRefuses,
  responseModeAdmissible,
  UNKNOWN_MODE_VERDICT,
  type ResponseModeVerdict,
} from "../services/baseline-access-modes.js";
import { loadAccessModeStates } from "../services/baseline-access-modes-loader.js";
import { baselineGeneratedItems } from "@aivo/db";
import {
  baselineReadinessBlockedTotal,
  assessmentGenerationFailureTotal,
  baselinePersonalizationFallbackTotal,
  baselineUncalibratedExcludedTotal,
} from "../lib/metrics.js";
import {
  personalizeBaselineSnapshot,
  type PersonalizationProvenance,
} from "../services/baseline-personalizer.js";
import {
  EMPTY_ACCESS_CONTEXT,
  resolveStartAccessContext,
  scopedStartAccess,
  presentationOnly,
  type BaselineAccessContext,
} from "../services/baseline-access-context.js";
import { parseGrade, PREK_GRADE } from "../services/baseline-bank-readiness.js";
import { completePrekObservationalBaseline } from "../services/prek-observational.js";
import { adultCapabilityReport, isAdultGradeBand } from "../services/adult-capability.js";

import {
  startServerSession,
  submitServerResponse,
  resumeServerSession,
  serializeServerSession,
  hydrateServerSession,
  type SerializedServerSession,
  type ServingEstimator,
} from "../services/baseline-session.js";
import {
  startDiscoveryBundle,
  submitDiscoveryResponse,
  resumeDiscoveryBundle,
  pauseDiscoveryBundle,
  isDiscoveryBundle,
  type DiscoveryBundleState,
  type DiscoveryPauseReason,
} from "../services/baseline-discovery-session.js";
import { resolveBundleCoverage } from "../services/discovery-coverage-service.js";
import {
  DISCOVERY_COVERAGE_BLUEPRINT_V1,
  DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
  coverageBlueprintHash,
  coverageItemsNeeded,
} from "../services/discovery-coverage-blueprint.js";
import { BASELINE_BANK_ID, BASELINE_SELECTION_VERSIONS } from "../services/assessment-bank-db.js";
import { activeBaselineSelection } from "../services/baseline-coverage.js";
import {
  DISCOVERY_SECTION_KEYS,
  legacyInferredCoverage,
  type DiscoveryBundleCoverage,
  type DiscoverySectionKey,
} from "@aivo/aivo-intelligence-contracts";
import { rawRevisionWire, readLatestAdaptiveProfile } from "../services/adaptive-profile-writer.js";
import { loadOnboardingProjection } from "../services/onboarding-projection.js";
import { evaluateLearnerWaiting } from "../services/onboarding-next-action.js";
import { evaluateDiscoveryState } from "../services/discovery-state.js";
import { isOneInProgressViolation } from "../services/baseline-one-in-progress.js";
import {
  finalizeBaselineSession,
  BASELINE_GRADE_UNRESOLVABLE,
} from "../services/baseline-finalizer.js";
import { assessmentRouteLog } from "../lib/route-log.js";

async function authenticate(req: any, reply: any) {
  const auth = req.headers.authorization;
  if (!auth?.startsWith("Bearer ")) return reply.status(401).send({ error: "Unauthorized" });
  try {
    req.user = await verifyJWT(auth.slice(7));
  } catch {
    return reply.status(401).send({ error: "Invalid token" });
  }
}

/**
 * A learner id that names nothing answers the baseline WRITES exactly like an
 * unauthorized caller (403 "Access denied") — no existence oracle. Platform
 * support, which may reach any learner, is the one caller told it is missing.
 */
function learnerNotReachable(reply: any, user: any) {
  if (String(user?.role ?? "").toUpperCase() === "PLATFORM_ADMIN") {
    return reply.status(404).send({ error: "Learner not found" });
  }
  return reply.status(403).send({ error: "Access denied" });
}

async function loadLearner(db: any, learnerId: string) {
  let [learner] = await db.select().from(learners).where(eq(learners.id, learnerId)).limit(1);
  if (!learner) {
    [learner] = await db.select().from(learners).where(eq(learners.userId, learnerId)).limit(1);
  }
  return learner ?? null;
}

/** /respond on a run that is not in progress (typed 409; see `sessionNotInProgress`). */
const SESSION_NOT_IN_PROGRESS = "baseline_session_not_in_progress";

/**
 * /respond refusal for a run that no longer takes answers. A run awaiting
 * finalization answers the typed `baseline_awaiting_finalization` (action
 * `finalize`); a finalized run keeps its existing answer. Any other status (an abandoned run — see
 * migration 0297 and /start's unresumable-run rule) is the typed
 * `baseline_session_not_in_progress`: answering it again can never succeed
 * (`retryable: false`); POST /start resumes the learner's current run or
 * opens a new one. `status` is omitted when it could not be read.
 */
function sessionNotInProgress(reply: any, status: string | null, sessionId?: string) {
  // Every response is saved and the run awaits its finalize: the one thing
  // left to do is POST /finalize for THIS session (never a new run).
  if (status === "awaiting_finalization") {
    return reply.status(409).send({
      error: "Session already completed",
      code: BASELINE_AWAITING_FINALIZATION,
      action: "finalize",
      retryable: false,
      ...(sessionId ? { sessionId } : {}),
    });
  }
  if (status === "completed") return reply.status(409).send({ error: "Session already completed" });
  return reply.status(409).send({
    error: SESSION_NOT_IN_PROGRESS,
    code: SESSION_NOT_IN_PROGRESS,
    ...(status !== null ? { status } : {}),
    retryable: false,
  });
}

/** Bank-build params persisted alongside the session so respond/finalize
 *  rebuild the IDENTICAL snapshot the session started on. */
interface BankParams {
  gradeBand: string | null;
  countPerSubject: number;
  /**
   * Four-area Discovery (contract §1.9): the selection algorithm the session
   * pinned at start. Absent = legacy per-subject selection, byte-identical, so
   * an in-flight legacy session's pinned snapshot hash keeps verifying. Present
   * = `discovery-v1` sectioned selection. Set ONLY on NEW sessions when the
   * rollout knob is on; never back-filled onto a legacy session.
   */
  selectionVersion?: (typeof BASELINE_SELECTION_VERSIONS)[number];
  /**
   * The frozen bank version the session pinned at start. Written for every
   * session served from the DB bank (K12-7); before that, for Discovery
   * sessions only — an older legacy session's pin is its `bankRef.bankVersion`
   * (`sessionSnapshotParams`). Never set for the dev seed.
   */
  bankVersion?: string;
  /**
   * The bank version each subject's items were drawn from (raw bank subject →
   * version), recorded at start for every session served from the DB bank
   * (K12-7). Carried on every state rewrite with the rest of `bankParams`.
   */
  subjectBankVersions?: Record<string, string>;
  /**
   * K-T4: the language each subject is measured in, decided once at start
   * (`placement-language.ts`) and re-applied on every rebuild, so a session
   * never changes a subject's language. Absent on every session started
   * before K-T4: all English, rebuilt byte-identically.
   */
  placementLanguage?: PlacementLanguagePin;
}

/**
 * Four-area Discovery sections rollout gate (contract §1.9). A conservative
 * operator knob, like `AIVO_BASELINE_ESTIMATOR`: OFF ⇒ NEW sessions keep the
 * legacy single run (every in-flight session already does, whatever the knob),
 * ON ⇒ NEW `/start` stamps `selectionVersion: "discovery-v1"` and runs the
 * sectioned bundle. Read at call time so a rollout / rollback needs no redeploy.
 */
function discoverySectionsEnabled(): boolean {
  // One reading of the knob, shared with the coverage answer learning-svc
  // asks before it sends a child to the baseline (baseline-coverage.ts).
  return activeBaselineSelection() === "discovery-v1";
}
/**
 * The learner's own access/response choices from the pre-run access check.
 *
 * PRESENTATION ONLY. These steer how an item is offered (read-aloud, response
 * surface, partner/AAC support) and are recorded as run provenance. They must
 * never be scored, and must never move theta — ADR 0009 Rule A. `responseMode`
 * in particular records HOW the learner answered, not how well.
 */
export interface AccessPreferences {
  responseMode?: "touch" | "keyboard" | "speech" | "partner" | "aac";
  readAloud?: "always" | "onRequest" | "off";
  /**
   * B14: the client's attestation of the DEVICE microphone permission when
   * `responseMode` is speech. The server cannot verify a device permission;
   * it records the attestation as provenance and admits speech only when the
   * server-side state is `requires_permission` AND this says "granted"
   * (never when the state is unavailable / pending_review).
   */
  microphonePermission?: "granted" | "denied" | "undetermined";
}

interface PersistedState extends SerializedServerSession {
  preparation?: Scope;
  bankParams: BankParams;
  /**
   * Four-area Discovery bundle state (present iff this is a discovery-v1
   * session): the per-section runs, the section order, the active section, the
   * pauses and the break count. The top-level `run`/`itemsAnswered` mirror the
   * current section / bundle total so onboarding-projection and the existing
   * clients keep working. Absent on every legacy session.
   */
  discovery?: DiscoveryBundleState;
  /**
   * The access choices the learner/parent made before the first item. The web
   * and mobile runners used to collect these (response mode, read-aloud) and
   * then throw them away — the start request carried no arguments at all, so
   * the server never learned that a learner needed read-aloud or answered via
   * a partner, could not honour them in item selection, and the finalized
   * profile recorded a hardcoded neutral default instead of the real choice.
   */
  accessPreferences?: AccessPreferences;
  /**
   * Adult/official access evidence loaded server-side at start (approved
   * profile revision + finalised IEP accommodations), with row-level
   * provenance. Presentation only — see baseline-access-context.ts.
   */
  accessContext?: BaselineAccessContext;
  /**
   * B14: the server state that admitted the requested primary response mode
   * at start (`available`, or `requires_permission` with the client's
   * "granted" attestation) and which truth produced it. Provenance only.
   */
  admittedModeState?: { state: string; source: string };
  /**
   * B14: whether this run reads items aloud at all (learner choice or adult
   * requirement). Respond re-applies the construct suppression from it.
   */
  readAloudRequested?: boolean;
  /** Learner exit ticket (self-report) + break telemetry, set at finalize. */
  exitTicket?: { feeling?: string; workedBest?: string[]; breaksTaken?: number };
  /**
   * Estimator shadow record, set at finalize (GL-A5-3 remainder): the live
   * SGD θ and the posterior (EAP) estimate over the same evidence, with
   * versions/SEs/agreement, plus which estimator actually served. Persisted
   * per-session so the estimator-cutover decision is made on measured
   * agreement across real sessions.
   */
  estimatorShadow?: unknown;
  /**
   * LLM-personalized item pool (baselineLlmPersonalization). Generated pools
   * cannot be deterministically rebuilt from bankParams, so the session
   * carries its own pool; `resolveSessionSnapshot` rehydrates it and the
   * pinned `itemPoolSnapshotHash` still rejects any drift. Server-side only —
   * the state column never reaches a client.
   */
  generatedBank?: {
    bankId: string;
    bankVersion: string;
    contentLanguage: string;
    items: ScoredBankItem[];
  };
  /** Where the served pool came from, for provenance/audit. */
  personalization?: PersonalizationProvenance;
  /**
   * WS4 — typed reason pool personalization did not run (governance refusal
   * or generation failure) when the enterprise flag asked for it. Disclosed
   * on /start and audit; absent when the flag is off or the pool served.
   */
  personalizationFallbackReason?: string;
  /**
   * ADR 0014 Decision 5 — frozen-instance serving ledger. `servedCount` is
   * the number of baseline_generated_items instances this session has
   * created (the next serving's `sequence`); `servedInstance` pins the
   * CURRENTLY PENDING serving the learner must answer. Sessions whose state
   * predates this field ("legacy") keep the pre-instance answer path — the
   * server never demands a servedItemId their client was never given.
   */
  servedCount?: number;
  servedInstance?: {
    id: string;
    sequence: number;
    /** Blueprint item id (== the payload's servedActivityId). */
    itemId: string;
    payloadHash: string;
  } | null;
}

/**
 * The wire item for an instance-tracked serving: frozen payload + provenance.
 *
 * The provenance the client renders as the item's monospace chip (ADR 0014
 * Decision 5, design `Baseline Warm-up.dc.html`) is exactly these three
 * facts, and all three are SERVER truth — never a client guess:
 *   - `itemMode`   — the configured AIVO_BASELINE_ITEM_MODE for this serve;
 *   - `sourceMode` — what the serving ACTUALLY was (llm_generated /
 *                    reviewed_bank / reviewed_bank_fallback / observational),
 *                    so an llm_preferred run that fell back says so;
 *   - `servedSequence` — the frozen instance's 0-based index in the session
 *                    ("frozen item N" is `servedSequence + 1`).
 * They ride beside the frozen payload rather than inside it: the payload hash
 * pins the presentation, and the mode/sequence are serving facts, not content.
 */
function servedWireItem(
  payload: Record<string, unknown>,
  instanceId: string,
  sourceMode: string,
  itemMode: string,
  servedSequence: number,
): Record<string, unknown> {
  return { ...payload, servedItemId: instanceId, sourceMode, itemMode, servedSequence };
}

/**
 * Lost-response replay for /respond (migration 0394's `answer_operation_id`).
 *
 * An answer can commit while its response never reaches the client. The
 * client then retries the same request, and before this the retry was refused
 * as `stale_served_item` (or, for the LAST answer, "Session already
 * completed") — leaving the client with no item and, for the last answer, no
 * way to tell the run was complete. When the retry names the operation id the
 * answered serving recorded, this returns the outcome that was lost:
 *
 *   - the run's CURRENT pending serving (the frozen payload, never
 *     regenerated), or
 *   - `done` + `awaitingFinalization` when it was the last answer.
 *
 * Nothing is scored, written or re-served that the run does not already hold.
 * Returns null — the ordinary checks then decide — unless ALL of these hold:
 * the session serves frozen instances; the named serving belongs to this
 * session, is answered, and carries the same operation id; it is the run's
 * MOST RECENT answer (an older one means the client is further behind and
 * must resume through /start); and the run is not parked.
 */
async function replayAnsweredServing(
  db: any,
  row: any,
  body: { operationId?: string; servedItemId?: string; servedActivityId: string; skipped?: boolean },
): Promise<Record<string, unknown> | null> {
  if (!body.operationId || !body.servedItemId) return null;
  if (row.collectionHoldReason) return null;
  if (row.status !== "in_progress" && row.status !== "awaiting_finalization") return null;
  const persisted = (row.state ?? {}) as PersistedState;
  if (typeof persisted.servedCount !== "number") return null;
  const [inst] = await db
    .select()
    .from(baselineGeneratedItems)
    .where(eq(baselineGeneratedItems.id, body.servedItemId))
    .limit(1);
  if (
    !inst ||
    inst.sessionId !== row.id ||
    inst.status !== "answered" ||
    !inst.answerOperationId ||
    inst.answerOperationId !== body.operationId ||
    inst.blueprintItemKey !== body.servedActivityId
  ) {
    return null;
  }
  const pending = persisted.servedInstance ?? null;
  const lastAnsweredSequence = persisted.servedCount - (pending ? 2 : 1);
  if (inst.sequence !== lastAnsweredSequence) return null;

  const isDisc = isDiscoveryBundle(persisted);
  const common = {
    sessionId: row.id,
    stateVersion: row.stateVersion ?? 0,
    itemsAnswered: persisted.itemsAnswered ?? 0,
    skipped: Boolean(body.skipped),
    earlyDone: (persisted.run as { earlyDone?: boolean } | undefined)?.earlyDone === true,
    // This is the stored outcome of an answer that already committed.
    replayed: true,
    ...(isDisc && row.coverage ? { discovery: row.coverage as DiscoveryBundleCoverage } : {}),
  };
  if (!pending) {
    if (row.status !== "awaiting_finalization") return null;
    return { ...common, item: null, done: true, awaitingFinalization: true, phase: "done" };
  }
  if (row.status !== "in_progress") return null;
  const [pendingRow] = await db
    .select()
    .from(baselineGeneratedItems)
    .where(eq(baselineGeneratedItems.id, pending.id))
    .limit(1);
  if (!pendingRow || pendingRow.sessionId !== row.id || pendingRow.status !== "served") return null;
  return {
    ...common,
    item: servedWireItem(
      pendingRow.generatedPayload as Record<string, unknown>,
      pendingRow.id,
      pendingRow.sourceMode,
      baselineItemMode(process.env),
      pendingRow.sequence ?? pending.sequence,
    ),
    done: false,
    phase: (persisted.run as { phase?: string } | undefined)?.phase ?? "independent",
  };
}

/**
 * The learner's completed preparation round for this start, or null.
 *
 * Preparation is OPTIONAL (owner decision): a round is used only when it is
 * unambiguous (the caller named it, or it is the learner's only round), every
 * requested report is in, it satisfies its scoped readiness, and the caller
 * may use that round's sponsor. Every other case (no round, several rounds, a
 * round still collecting, another sponsor's round) answers null and the start
 * goes ahead under the standard readiness rules. Only an unexpected error
 * propagates.
 */
async function optionalPreparation(
  db: any,
  actor: Actor,
  learner: NonNullable<Awaited<ReturnType<typeof loadLearner>>>,
  selector: Pick<Scope, "source" | "cycleId"> | undefined,
): Promise<PreparedStart | null> {
  let prepared: PreparedStart;
  try {
    prepared = await db.transaction((tx: any) => preparationStart(tx, learner, selector));
  } catch (err) {
    if (err instanceof PrelearnerError) return null;
    throw err;
  }
  return (await mayUseScopedRun(db, actor, learner, prepared.scope)) ? prepared : null;
}

/**
 * The learner's access sources could not be read and no unexpired snapshot
 * of their own last run exists. Deferred, not failed: nothing was created,
 * no item was served or scored, and the client renders a recoverable state
 * (retry) rather than a run that quietly lacks a documented support.
 */
async function sendAccessContextUnavailable(
  db: any,
  req: any,
  reply: any,
  learner: { id: string; tenantId: string | null },
  reason: string,
) {
  await emitAssessmentAudit({
    db,
    request: req,
    eventType: "BASELINE_START_BLOCKED",
    tenantId: learner.tenantId ?? null,
    learnerId: learner.id,
    resourceType: "access_context",
    details: { blocker: "access_context_unavailable", reason },
  }).catch(() => undefined);
  return reply.status(503).send({
    error: "access_context_unavailable",
    code: "access_context_unavailable",
    reason,
    retryable: true,
    recovery: { action: "retry" },
  });
}

const ITEM_UNAVAILABLE_503 = {
  error: BASELINE_ITEM_UNAVAILABLE,
  code: BASELINE_ITEM_UNAVAILABLE,
  retryable: true,
  state: "preparing",
} as const;

/**
 * Host-side serving-estimator decision (GL-A5-3 remainder). The live SGD
 * walk stays the serving estimator until an operator EXPLICITLY sets
 * AIVO_BASELINE_ESTIMATOR=posterior after reviewing the per-session shadow
 * records; anything else (unset, "sgd", a typo) serves SGD — placement
 * thresholds never change silently. Read at call time so a rollback takes
 * effect without redeploying.
 */
export function configuredServingEstimator(): ServingEstimator {
  return process.env.AIVO_BASELINE_ESTIMATOR === "posterior" ? "posterior" : "sgd";
}

/**
 * The snapshot a persisted session must be verified against: its own
 * generated pool when the run is LLM-personalized, else the deterministic
 * bank rebuild from bankParams.
 */
async function resolveSessionSnapshot(
  db: any,
  learnerId: string,
  persisted: PersistedState,
): Promise<BankSnapshot> {
  if (persisted.generatedBank) return makeSnapshot(persisted.generatedBank);
  // The frozen bank version the session PINNED (bankParams, else its bankRef) —
  // never whatever version is the default by now.
  return resolveBaselineSnapshot(db, sessionSnapshotParams(learnerId, persisted));
}

export async function registerBaselineRunRoutes(app: FastifyInstance) {
  // adaptiveBaselineV2 kill-switch. The k8s configmap sets the flag TRUE in
  // staging/production (this is the production onboarding baseline); turning
  // it off answers 503 feature_disabled here, and the web onboarding client
  // already routes 503/unconfigured to the legacy local baseline — so the
  // disabled workflow is the tested legacy path, not an outage.
  app.addHook("onRequest", async (request, reply) => {
    if (!request.url.startsWith("/api/baseline/")) return;
    if (resolveEnterpriseFlags(process.env).adaptiveBaselineV2) return;
    return reply
      .code(503)
      .send({ error: "feature_disabled", feature: "adaptiveBaselineV2" });
  });

  // ===================================================================
  // POST /api/baseline/:learnerId/start
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/start",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          properties: {
            preparation: { type:"object", required:["source","cycleId"], additionalProperties:false, properties:{source:{type:"string",enum:["family","district"]},cycleId:{type:"string",format:"uuid"}} },
            readingDifficulty: { type: "boolean" },
            gradeBand: { type: "string" },
            // The access check the learner/parent just completed. PRESENTATION
            // ONLY — see the accessPreferences note below. `priorTheta` is
            // deliberately NOT accepted here: see the seeding note below.
            accessPreferences: {
              type: "object",
              properties: {
                responseMode: { type: "string", enum: ["touch", "keyboard", "speech", "partner", "aac"] },
                readAloud: { type: "string", enum: ["always", "onRequest", "off"] },
                microphonePermission: { type: "string", enum: ["granted", "denied", "undetermined"] },
              },
              additionalProperties: false,
            },
            // The learner's own yes from the assent step, when the client
            // collected one. Recorded on the run as its OWN fact — it is not
            // guardian consent, not an access selection and not collection
            // state. Only `given: true` is accepted: a learner who says "not
            // now" never starts a run, so there is nothing to record.
            learnerAssent: {
              type: "object",
              required: ["given"],
              properties: { given: { type: "boolean", enum: [true] } },
              additionalProperties: false,
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = (req.body ?? {}) as {
        preparation?: Pick<Scope,"source"|"cycleId">;
        readingDifficulty?: boolean;
        gradeBand?: string;
        accessPreferences?: AccessPreferences;
        learnerAssent?: { given: true };
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);

      // A run an assessment-svc image built before migration 0394 left
      // 'completed' and unfinalized (it can still do so during a rollout) is
      // mapped by 0394's own deterministic rule before anything is decided,
      // so it is found below as this learner's unfinished run.
      await normalizeLegacyUnfinalized(db, learner.id, "baseline_start");

      /** What /start answers for a run whose responses are complete. */
      const awaitingFinalizationBody = async (unfinished: any): Promise<Record<string, unknown>> => {
        const persisted = (unfinished.state ?? {}) as PersistedState;
        return {
          sessionId: unfinished.id,
          ...(persisted.bankRef
            ? { bank: { bankId: persisted.bankRef.bankId, bankVersion: persisted.bankRef.bankVersion } }
            : {}),
          // Nothing left to answer: the client's next call is POST /finalize
          // for THIS session. A new run is never offered while it is pending.
          item: null,
          done: true,
          resumed: true,
          awaitingFinalization: true,
          itemsAnswered: persisted.itemsAnswered ?? 0,
          phase: "done",
          accessContext: presentationOnly(persisted.accessContext ?? EMPTY_ACCESS_CONTEXT),
          authority: { capability: authority.capability, performance: authority.performance },
          finalization: await readFinalizationStatus(db, learner, unfinished),
          ...(isDiscoveryBundle(persisted) && unfinished.coverage
            ? { discovery: unfinished.coverage as DiscoveryBundleCoverage }
            : {}),
        };
      };

      // THE LEARNER'S EXACT UNFINISHED RUN, before any new run is considered
      // (ADR 0009 §4 "Finish later" keeps every answer; migration 0394: at
      // most ONE run per learner is in progress or awaiting finalization).
      //   - awaiting finalization → answered `done` with its finalization
      //     status; the client finalizes THAT session;
      //   - in progress → its pending item is re-served;
      //   - in progress with nothing left to serve → its responses are
      //     complete, so it becomes awaiting finalization (it used to be
      //     abandoned, which threw the answers away and opened a new run);
      //   - in progress but not honestly resumable (drifted bank, a pinned
      //     serving that is gone) → abandoned, its answers stay in the row,
      //     and a new session opens below. A concurrent start's
      //     just-committed winner is only ever resumed, never abandoned
      //     (`abandonUnresumable: false`).
      // Resuming is a discovery write: consent is rechecked first, serialized
      // against a withdrawal, and a refusal parks the run.
      const serveUnfinished = async (
        { abandonUnresumable }: { abandonUnresumable: boolean } = { abandonUnresumable: true },
      ): Promise<{ status: number; body: Record<string, unknown> } | null> => {
        const inProgress = await findUnfinishedSession(db, learner.id);
        if (!inProgress) return null;
        // Preparation is OPTIONAL (owner decision): the learner's one
        // unfinished run resumes whatever preparation round the caller names
        // or omits. A run pinned to a round is still never opened by an adult
        // that round's sponsor does not authorize.
        const pin = (inProgress.state as PersistedState | undefined)?.preparation;
        if (pin && !(await mayUseScopedRun(db, user, learner, pin))) {
          return { status: 403, body: { error: "Access denied" } };
        }

        try {
          await db.transaction(async (tx: any) => {
            await assertConsentForCollection(tx, learner);
            // A permitted resume lifts a hold left by an earlier refusal.
            if (inProgress.collectionHoldReason) {
              await tx
                .update(adaptiveBaselineSessions)
                .set({ collectionHoldReason: null, collectionHoldAt: null })
                .where(eq(adaptiveBaselineSessions.id, inProgress.id));
            }
          });
        } catch (err) {
          if (!(err instanceof GuardianConsentNotEffectiveError)) throw err;
          await parkForConsent(db, inProgress.id);
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_COLLECTION_PARKED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceId: inProgress.id,
            resourceType: "adaptive_baseline_session",
            details: { reason: "guardian_consent_not_effective", on: "resume" },
          });
          return { status: 409, body: consentRequiredBody(inProgress.id) };
        }
        if (inProgress.status === "awaiting_finalization") {
          return { status: 200, body: await awaitingFinalizationBody(inProgress) };
        }
        let nothingLeftToServe = false;
        try {
          const persisted = inProgress.state as PersistedState;
          const existingSnapshot = await resolveSessionSnapshot(db, learner.id, persisted);
          // Four-area Discovery bundles resume the CURRENT section's pending
          // item and re-serve the bundle's coverage; legacy sessions keep the
          // single-run resume unchanged.
          let resumed: { item: RenderSafeItem | null; done: boolean; itemsAnswered: number; phase: string };
          let discoveryCoverage: DiscoveryBundleCoverage | null = null;
          if (isDiscoveryBundle(persisted)) {
            const r = resumeDiscoveryBundle({
              discovery: persisted.discovery,
              bankRef: persisted.bankRef,
              itemsAnswered: persisted.itemsAnswered,
              snapshot: existingSnapshot,
            });
            resumed = { item: r.item, done: r.done, itemsAnswered: r.itemsAnswered, phase: r.phase };
            discoveryCoverage = await resolveBundleCoverage(db, {
              learnerId: learner.id,
              bundleId: inProgress.id,
              snapshot: existingSnapshot,
              discovery: persisted.discovery,
              gradeBand: persisted.bankParams?.gradeBand ?? learner.gradeLevel ?? null,
              finalized: false,
              evaluatedAt: new Date().toISOString(),
              estimator: configuredServingEstimator(),
            });
          } else {
            const existing = hydrateServerSession(persisted);
            const r = resumeServerSession({ session: existing, snapshot: existingSnapshot });
            resumed = { item: r.item, done: r.done, itemsAnswered: r.itemsAnswered, phase: r.phase };
          }
          if (!resumed.done && resumed.item) {
            // Instance-tracked sessions re-serve the FROZEN payload (an
            // already-served presentation is never regenerated); legacy
            // sessions keep the plain render-safe item.
            let wireItem: Record<string, unknown> = resumed.item as unknown as Record<
              string,
              unknown
            >;
            if (persisted.servedCount !== undefined && persisted.servedInstance) {
              const [instRow] = await db
                .select()
                .from(baselineGeneratedItems)
                .where(eq(baselineGeneratedItems.id, persisted.servedInstance.id))
                .limit(1);
              if (
                instRow &&
                instRow.sessionId === inProgress.id &&
                instRow.status === "served" &&
                instRow.blueprintItemKey === resumed.item.servedActivityId
              ) {
                wireItem = servedWireItem(
                  instRow.generatedPayload as Record<string, unknown>,
                  instRow.id,
                  instRow.sourceMode,
                  // Policy mode = the currently configured one; the per-serve
                  // truth is `instRow.sourceMode`, which is frozen on the row
                  // and is what the chip leads with.
                  baselineItemMode(process.env),
                  instRow.sequence ?? persisted.servedInstance.sequence,
                );
              } else {
                // The frozen row is gone/answered while the state still pins
                // it — fail closed exactly like snapshot drift below.
                throw new Error("served_instance_missing_on_resume");
              }
            }
            return {
              status: 200,
              body: {
                sessionId: inProgress.id,
                bank: { bankId: existingSnapshot.bankId, bankVersion: existingSnapshot.bankVersion },
                item: wireItem,
                done: false,
                resumed: true,
                itemsAnswered: resumed.itemsAnswered,
                phase: resumed.phase,
                accessContext: presentationOnly(persisted.accessContext ?? EMPTY_ACCESS_CONTEXT),
                authority: { capability: authority.capability, performance: authority.performance },
                // K-T4: the language each subject is measured in (the pin).
                placementLanguage: placementLanguageResult(
                  persisted.bankParams?.placementLanguage,
                  measuredInLanguageBySubject(existingSnapshot),
                ),
                ...(discoveryCoverage ? { discovery: discoveryCoverage } : {}),
              },
            };
          }
          // The pool verified and the run simply holds no item to serve: its
          // responses are complete.
          nothingLeftToServe = true;
        } catch (err: any) {
          // Snapshot drift since the session started — the old run can't be
          // resumed honestly.
          assessmentRouteLog.logger.warn({ err_message: err?.message, sessionId: inProgress.id }, "baseline_resume_failed");
        }
        if (nothingLeftToServe) {
          // Only from the exact row that was read: a concurrent answer or
          // pause that moved it decides for itself.
          const [moved] = await db
            .update(adaptiveBaselineSessions)
            .set({
              status: "awaiting_finalization",
              completedAt: inProgress.completedAt ?? new Date(),
              updatedAt: new Date(),
              stateVersion: (inProgress.stateVersion ?? 0) + 1,
            })
            .where(
              and(
                eq(adaptiveBaselineSessions.id, inProgress.id),
                eq(adaptiveBaselineSessions.status, "in_progress"),
                eq(adaptiveBaselineSessions.stateVersion, inProgress.stateVersion ?? 0),
              ),
            )
            .returning();
          assessmentRouteLog.logger.info({ sessionId: inProgress.id, moved: Boolean(moved) }, "baseline_resume_responses_complete");
          // It moved under us: a last answer (this image writes
          // awaiting_finalization; an image built before 0394 writes
          // 'completed', mapped here by the same rule) or a pause. Decide on
          // the row as it now is.
          if (!moved) await normalizeLegacyUnfinalized(db, learner.id, "baseline_start");
          const current = moved ?? (await findUnfinishedSession(db, learner.id));
          if (current?.status === "awaiting_finalization") {
            return { status: 200, body: await awaitingFinalizationBody(current) };
          }
          // It moved under us and still takes answers: the caller retries.
          return {
            status: 409,
            body: { error: "baseline_session_in_progress", code: "baseline_session_in_progress", retryable: true },
          };
        }
        if (!abandonUnresumable) return null;
        // Abandon it (answers stay persisted in the row) and open a fresh
        // session below. Only while still in progress: a concurrent respond
        // that just completed it keeps its status.
        await db
          .update(adaptiveBaselineSessions)
          .set({ status: "abandoned", updatedAt: new Date() })
          .where(
            and(
              eq(adaptiveBaselineSessions.id, inProgress.id),
              eq(adaptiveBaselineSessions.status, "in_progress"),
            ),
          );
        return null;
      };
      const served = await serveUnfinished();
      if (served) return reply.status(served.status).send(served.body);

      // ─────────────────────────────────────────────────────────────────
      // CARE-TEAM READINESS GATE (ADR 0014 Decision 3). Evaluated AFTER the
      // resume short-circuit (a run that already started is governed by its
      // PINNED policy, so resuming stays allowed) and BEFORE any session row
      // exists. strict startGate + !canStart ⇒ typed 409 with the full
      // readiness projection, a persisted snapshot of the refusal, and NO
      // session row. advisory startGate lists blockers but never blocks.
      // ─────────────────────────────────────────────────────────────────
      const loadedReadiness = await loadBaselineReadiness(db, { learnerId: learner.id });
      // OPTIONAL PREPARATION (owner decision). A completed preparation round
      // the caller may use contributes its signed reports to this run (its
      // readiness entries, access context and pinned manifest). A missing,
      // ambiguous, incomplete or unauthorized round never blocks the start:
      // the run then starts under the readiness rules above, unchanged. The
      // round is only looked up once guardian consent is effective.
      const consentMissing = loadedReadiness.readiness.blockers.some(
        (b) => b.code === READINESS_BLOCKER_CODES.guardianConsent,
      );
      const prepared = consentMissing
        ? null
        : await optionalPreparation(db, user, learner, body.preparation);
      const readinessCtx = prepared
        ? scopePreparationPolicy(loadedReadiness, prepared.receipts, prepared.scope.source, prepared.frozen)
        : loadedReadiness;

      // GUARDIAN CONSENT (BD-1 item 2 — defence in depth beside the web BFF's
      // pre-collection gate). The readiness loader evaluated the canonical
      // governance consent ledger; a missing consent blocks the start in
      // EVERY start-gate mode (consent is a legal precondition, not policy),
      // with a typed refusal the client routes to the consent step.
      if (
        readinessCtx.readiness.blockers.some(
          (b) => b.code === READINESS_BLOCKER_CODES.guardianConsent,
        )
      ) {
        baselineReadinessBlockedTotal.increment(1, {
          reason: READINESS_BLOCKER_CODES.guardianConsent,
        });
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "BASELINE_START_BLOCKED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceType: "guardian_consent",
          details: { blocker: READINESS_BLOCKER_CODES.guardianConsent },
        });
        return reply.status(409).send({
          error: "guardian_consent_required",
          code: "guardian_consent_required",
          action: "record_consent",
          retryable: false,
          readiness: readinessCtx.readiness,
        });
      }

      if (readinessCtx.set.startGate === "strict" && !readinessCtx.readiness.canStart) {
        for (const b of readinessCtx.readiness.blockers) {
          baselineReadinessBlockedTotal.increment(1, { reason: b.code });
        }
        const blockedSnap = await persistReadinessSnapshot(db, {
          learner,
          readiness: readinessCtx.readiness,
          trigger: "baseline_start",
        });
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "BASELINE_START_BLOCKED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: blockedSnap.id,
          resourceType: "baseline_readiness_snapshot",
          details: {
            requirementSetId: readinessCtx.set.id,
            requirementSetVersion: readinessCtx.set.version,
            policyHash: readinessCtx.set.policyHash,
            blockerCodes: readinessCtx.readiness.blockers.map((b) => b.code),
          },
        });
        return reply.status(409).send({
          error: BASELINE_PREREQ_ERROR,
          code: BASELINE_PREREQ_ERROR,
          readiness: readinessCtx.readiness,
        });
      }

      // The ENROLLED grade (server record) wins over a client-supplied band:
      // with grade-window selection and grade-derived priors live, the band is
      // now a measurement-adjacent input, and a caller must not be able to
      // shift a learner's item window by sending a different grade. The body
      // field remains only as a fallback for genuinely ungraded learners.
      // Four-area Discovery: NEW sessions pin `selectionVersion: "discovery-v1"`
      // when the rollout knob is on (contract §1.9). The `bankVersion` is pinned
      // below once the snapshot resolves it, so respond/finalize rebuild the
      // SAME frozen bank + selection. A legacy in-flight session carries neither
      // and replays byte-identically.
      const isDiscovery = discoverySectionsEnabled();
      const bankParams: BankParams = {
        gradeBand: learner.gradeLevel ?? body.gradeBand ?? null,
        countPerSubject: 6,
        ...(isDiscovery ? { selectionVersion: "discovery-v1" as const } : {}),
      };
      // ADULT / POST-SECONDARY CAPABILITY GATE (GL-A5-4 remainder). An adult
      // grade band used to fall through parseGrade() as "unknown grade" and
      // take the WHOLE child K-12 bank — a child instrument silently served
      // as an adult measurement. Adult support is now an explicit capability
      // state derived from the live bank (adult-authored items in
      // frozen+approved versions, same floors as K-12); until qualified
      // adult instrument content exists the honest answer is a typed refusal
      // carrying the capability report, never a mis-labelled run.
      if (isAdultGradeBand(bankParams.gradeBand)) {
        const capability = await adultCapabilityReport(db);
        if (!capability.supported) {
          assessmentRouteLog.logger.warn(
            { reason: capability.reason, grade_band: bankParams.gradeBand },
            "baseline_adult_unsupported",
          );
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_START_BLOCKED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceType: "adult_capability",
            details: { reason: capability.reason, stage: capability.stage },
          });
          return reply.status(409).send({
            error: "adult_baseline_unsupported",
            code: "adult_baseline_unsupported",
            capability,
          });
        }
      }
      // PREK INTERIM OBSERVATIONAL ROUTE (BD-3 item 5; owner decision H-4 —
      // the full play-based PreK discovery is BD-5). A PreK learner NEVER
      // opens a scored K-12 bank run: before parseGrade knew PreK, the whole
      // bank was "in range" and a 4-year-old drew grade 1–10 items. The
      // session completes immediately as observational, placement is the
      // honest PreK interim (delivery at K, every subject not_measured), and
      // lessons can start straight away.
      // J4: a PRE_SYMBOLIC learner at ANY grade takes the same observational
      // route — never scored multiple choice — placed at the enrolled grade
      // with every subject not measured.
      const observationalPathway =
        parseGrade(bankParams.gradeBand) === PREK_GRADE
          ? ("prek" as const)
          : isObservationalLearner(learner)
            ? ("pre_symbolic" as const)
            : null;
      if (observationalPathway) {
        const prekAccess = prepared
          ? await scopedStartAccess(db, learner, prepared.receipts)
          : await resolveStartAccessContext(db, learner, { log: assessmentRouteLog.logger });
        if (!prekAccess.ok) return sendAccessContextUnavailable(db, req, reply, learner, prekAccess.reason);
        const prekAccessContext: BaselineAccessContext = prekAccess.context;
        const prek = await completePrekObservationalBaseline(db, {
          learner,
          readinessCtx,
          preparation:prepared,
          accessPreferences: body.accessPreferences,
          accessContext: prekAccessContext,
          request: req,
          log: assessmentRouteLog.logger,
          pathway: observationalPathway,
        });
        return reply.send(prek);
      }

      // A bank that cannot measure this learner's grade band is an explicit,
      // operator-actionable UNAVAILABLE state — never a silently mis-levelled
      // run. 503 (not 500): the deployment is misconfigured, not broken, and
      // the condition clears by importing an adequate bank.
      let snapshot;
      try {
        snapshot = await resolveBaselineSnapshot(db, { learnerId: learner.id, ...bankParams });
      } catch (err: any) {
        // A discovery-v1 session never falls back to the dev seed or another
        // bank version (contract P01a-5): a pinned bank that is not servable is
        // a typed refusal. resolveBaselineSnapshot already throws for that.
        if (err?.code === "bank_insufficient") {
          assessmentRouteLog.logger.error(
            { learner_grade_band: bankParams.gradeBand, coverage: err.report },
            "baseline_bank_insufficient",
          );
          // Typed like the other refusals (`code` beside `error`, and an
          // explicit retryable:false): this clears when an adequate bank is
          // imported/approved, never by the caller retrying — so clients can
          // render an honest "not available for this grade yet" state
          // instead of a retry card that can never succeed.
          return reply.status(503).send({
            error: "bank_insufficient",
            code: "bank_insufficient",
            retryable: false,
            gradeBand: bankParams.gradeBand,
            blockers: err.report?.blockers ?? [],
          });
        }
        // No frozen, review-approved bank version is servable here (an empty
        // bank database, only pending or unfrozen versions). The same kind of
        // operator-actionable UNAVAILABLE state as bank_insufficient, typed
        // the same way: it used to surface as an untyped 500, which a client
        // can only read as a transient failure and retry forever (K12-7).
        if (err?.code === "bank_unavailable") {
          assessmentRouteLog.logger.error(
            { learner_grade_band: bankParams.gradeBand, reason: err.reason },
            "baseline_bank_unavailable",
          );
          return reply.status(503).send({
            error: "bank_unavailable",
            code: "bank_unavailable",
            reason: err.reason,
            retryable: false,
            gradeBand: bankParams.gradeBand,
          });
        }
        throw err;
      }

      // Pin the resolved bank version so respond/finalize rebuild the SAME
      // frozen bank (and, for Discovery, the same sectioned selection), and
      // record which version each subject's pool came from. Every session
      // served from the DB bank pins it (K12-7): a legacy session used to
      // keep "the latest servable" rebuild, which stopped replaying the moment
      // another version became the default. The dev seed is not a version of
      // the DB bank and is never pinned as one.
      if (isDiscovery || snapshot.bankId === BASELINE_BANK_ID) {
        bankParams.bankVersion = snapshot.bankVersion;
        bankParams.subjectBankVersions = subjectBankVersionsOf(snapshot);
      }

      // LLM POOL PERSONALIZATION — psychometrically governed (WS4).
      //
      // The pool generator produces WHOLLY NEW items with model-authored
      // answer keys — no calibrated blueprint, so no path to theta
      // eligibility under the sealed-scorecard contract. It is therefore
      // permitted only in dev/test with an explicit opt-in
      // (AIVO_BASELINE_ALLOW_UNCALIBRATED_POOL=true) and NEVER in
      // production/staging, regardless of the enterprise flag. Even when it
      // runs, every generated item is marked `uncalibrated`, which the bank
      // layer excludes from serving and from every theta path: the reviewed
      // calibrated bank remains the sole scored measurement source, and the
      // generated items are retained as held-for-offline-calibration
      // material only. The certified path for AI personalization of SCORED
      // items is the blueprint-preserving presenter under
      // AIVO_BASELINE_ITEM_MODE (scorecard-gated at boot).
      let personalization: PersonalizationProvenance | undefined;
      let personalizationFallbackReason: string | undefined;
      const poolDecision = evaluateScoredPoolPersonalization(
        resolveEnterpriseFlags(process.env).baselineLlmPersonalization,
        process.env,
      );
      // The LLM-personalized pool is a LEGACY-selection artifact (it buckets by
      // raw subject and cannot be rebuilt deterministically from bankParams); a
      // sectioned discovery-v1 bundle never uses it. The pool reads child-wide
      // reports, so a run prepared from a source-bound round never uses it
      // either: that run keeps the calibrated bank and its permitted presenter.
      if (!prepared && !isDiscovery && poolDecision.permitted) {
        try {
          const personalized = await personalizeBaselineSnapshot(db, {
            learner: {
              id: learner.id,
              tenantId: learner.tenantId,
              gradeLevel: bankParams.gradeBand,
              functioningLevel: learner.functioningLevel,
            },
            bankSnapshot: snapshot,
            log: assessmentRouteLog.logger,
          });
          if (personalized) {
            snapshot = personalized.snapshot;
            personalization = personalized.provenance;
          } else {
            personalizationFallbackReason = "personalizer_preconditions_unmet";
          }
        } catch (err: any) {
          personalizationFallbackReason = "personalizer_error";
          assessmentRouteLog.logger.warn({ err_message: err?.message }, "baseline_personalization_failed");
        }
      } else if (poolDecision.reason !== "flag_off") {
        // The flag asked for personalization but governance refused (or the
        // run is source-scoped) — record the honest reason (disclosed on the
        // start response + audit) and count it so the fallback rate is
        // observable.
        personalizationFallbackReason =
          prepared && poolDecision.permitted ? "source_scoped_bank" : poolDecision.reason;
        baselinePersonalizationFallbackTotal.increment(1, { reason: poolDecision.reason });
        assessmentRouteLog.logger.info(
          { reason: poolDecision.reason },
          "baseline_pool_personalization_refused_serving_reviewed_bank",
        );
      }

      // PLACEMENT LANGUAGE (K-T4). The learner's instruction language is
      // asked for; each subject is measured in it only when the subject is
      // certified for placement in that language AND every item the
      // selection drew for it has a REVIEWED placement variant (never a
      // machine draft). Otherwise the subject is measured in English and the
      // response says so. Selection above is language-blind, so an English
      // start is byte-identical; the decision is pinned in bankParams and
      // re-applied on every rebuild.
      const instruction = await resolveLearnerInstructionLanguage(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId ?? null,
        log: assessmentRouteLog.logger,
      });
      bankParams.placementLanguage = decidePlacementLanguage({
        snapshot,
        requested: { locale: instruction.locale, source: instruction.source },
      });
      snapshot = applyPlacementLanguage(snapshot, bankParams.placementLanguage);

      // θ SEED — SERVER-SIDE ONLY.
      //
      // `priorTheta` used to be read straight off the request body and fed into
      // the run's starting theta. The runner walks theta from that seed
      // (packages/adaptive-baseline: `theta: opts.priorTheta ?? 0`, then a plain
      // SGD update per response with no shrinkage), so ANY caller holding a
      // learner or parent JWT could set the learner's starting ability estimate
      // and materially bias the committed placement — in a route whose own
      // header promises the client supplies no measurement input.
      //
      // The seed now comes only from the learner's own prior server-measured
      // placement, matching the re-baseline pattern in learner-profile.ts.
      // Absent a prior baseline it stays undefined and the run starts at 0.
      let priorTheta: number | undefined;
      let seedSource: "prior_measurement" | "enrolled_grade" | "teacher_reported_grade" | "none" =
        "none";
      const [profileRow] = await db
        .select({ thetaPlacement: learnerProfiles.thetaPlacement })
        .from(learnerProfiles)
        .where(eq(learnerProfiles.learnerId, learner.id))
        .limit(1);
      if (profileRow && Number.isFinite(profileRow.thetaPlacement)) {
        priorTheta = profileRow.thetaPlacement;
        seedSource = "prior_measurement";
      } else {
        // No prior measurement → seed from the ENROLLED grade on the bank's
        // difficulty ladder (b ≈ (grade-4)·0.55), so a 10th grader's first
        // items are grade-appropriate instead of θ=0 (≈ grade 4). This is a
        // STARTING HYPOTHESIS from a server-held enrollment record — standard
        // CAT practice, not a measurement input: the estimate walks freely
        // from it and the learner's responses alone determine the placement.
        //
        // BD-2 item 5: the TEACHER-REPORTED grade (the latest completed
        // teacher assessment's gradeLevel) is the SECOND hypothesis — used
        // only when the enrolled grade is absent/unparseable, and like the
        // enrolled grade it seeds the starting point only, never a
        // measurement. Which hypothesis seeded the run is logged.
        let grade = parseGrade(bankParams.gradeBand);
        if (grade !== null) {
          seedSource = "enrolled_grade";
        } else if (!prepared) {
          // A source-scoped run reads no child-wide adult report, so it keeps
          // the neutral starting estimate instead.
          const [teacherRow] = await db
            .select({ gradeLevel: teacherAssessments.gradeLevel })
            .from(teacherAssessments)
            .where(
              and(
                eq(teacherAssessments.learnerId, learner.id),
                isNotNull(teacherAssessments.completedAt),
                isNotNull(teacherAssessments.gradeLevel),
              ),
            )
            .orderBy(desc(teacherAssessments.completedAt))
            .limit(1);
          const teacherGrade = parseGrade(teacherRow?.gradeLevel ?? null);
          if (teacherGrade !== null) {
            grade = teacherGrade;
            seedSource = "teacher_reported_grade";
          }
        }
        if (grade !== null) {
          priorTheta = Math.max(-2.5, Math.min(3.5, (grade - 4) * 0.55));
        }
      }
      assessmentRouteLog.logger.info(
        { learner_id: learner.id, seed_source: seedSource },
        "baseline_start_theta_seed_source",
      );

      // ACCESS PREFERENCES — presentation only, never a measurement input.
      // A learner who asked for read-aloud is a light-reading learner for item
      // SELECTION purposes (the runner's lightReading tie-break), which is the
      // same lever the explicit readingDifficulty flag pulls. It changes which
      // equally-informative item is offered, never the theta update.
      const accessPreferences: AccessPreferences | undefined = body.accessPreferences;

      // ADULT/OFFICIAL ACCESS CONTEXT (AIVO-P1-08). Load the learner's
      // authorized access evidence — the approved profile revision's access
      // profile and finalised IEP accommodations — so a documented read-aloud
      // or AAC need shapes presentation even when nobody re-declares it in the
      // pre-run access check. Additive only: it can turn supports ON, never
      // override the learner's own choices off. A failed load degrades to
      // no-context with a warning (supports are additive; the run must not be
      // blocked by an unreadable side store), and provenance is persisted on
      // the session either way.
      // learner.parentId activates the canonical-row tiers (BD-2 item 2 /
      // owner decision H-2): presentation accommodations from adult answers
      // apply at start, before any staff approval. Presentation only.
      //
      // An unreadable source no longer degrades to EMPTY_ACCESS_CONTEXT —
      // that read exactly like "no supports recorded" and silently dropped a
      // documented requirement. The learner's own last recorded context
      // stands in until it expires; with none, the run is deferred with a
      // retryable state and nothing is created.
      // A prepared run reads its round's signed reports only; an unprepared
      // run reads the learner's own access sources, as before.
      const startAccess = prepared
        ? await scopedStartAccess(db, learner, prepared.receipts)
        : await resolveStartAccessContext(db, learner, { log: assessmentRouteLog.logger });
      if (!startAccess.ok) return sendAccessContextUnavailable(db, req, reply, learner, startAccess.reason);
      const accessContext: BaselineAccessContext = startAccess.context;

      // ACCESS-MODE STATE GATE (B14). A requested primary response mode must
      // be AVAILABLE by server truth: a partner/AAC mode no adult has
      // confirmed is pending_review; speech without a working speech service
      // is unavailable; speech whose service is ready still needs the DEVICE
      // microphone, which only the client can attest. Anything else is a
      // typed 409 — never a run labelled with a mode it did not have. Touch
      // and keyboard are always available, so the common case costs nothing.
      const requestedMode = accessPreferences?.responseMode;
      let admittedModeState: { state: string; source: string } | null = null;
      if (requestedMode && requestedMode !== "touch" && requestedMode !== "keyboard") {
        const loadedModes = await loadAccessModeStates(db, {
          learner,
          accessContext,
          includeSpeech: requestedMode === "speech",
          authorization: req.headers.authorization,
          log: assessmentRouteLog.logger,
        });
        const status = loadedModes.modes.find((m) => m.mode === requestedMode);
        const verdict: ResponseModeVerdict = status
          ? responseModeAdmissible(status, accessPreferences?.microphonePermission)
          : UNKNOWN_MODE_VERDICT;
        if (!verdict.ok) {
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_START_BLOCKED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceType: "access_mode",
            details: { blocker: "mode_not_available", mode: requestedMode, state: verdict.state, reason: verdict.reason },
          });
          return reply.status(409).send({
            error: "mode_not_available",
            code: "mode_not_available",
            mode: requestedMode,
            state: verdict.state,
            reason: verdict.reason,
            retryable: verdict.retryable,
            ...(verdict.recovery ? { recovery: verdict.recovery } : {}),
            ...(status ? { source: status.source } : {}),
          });
        }
        admittedModeState = status ? { state: status.state, source: status.source } : null;
      }

      const readingDifficulty =
        body.readingDifficulty === true ||
        accessPreferences?.readAloud === "always" ||
        accessContext.requiresReadAloud;
      // Would this run read items aloud at all? Drives the per-item construct
      // suppression marker (a decoding item is never read aloud — the served
      // payload says so instead of silently applying or dropping the support).
      const readAloudRequested =
        accessPreferences?.readAloud === "always" ||
        accessPreferences?.readAloud === "onRequest" ||
        (accessPreferences?.readAloud === undefined && accessContext.requiresReadAloud);

      // Four-area Discovery opens ONE bundle with per-section runs; a legacy
      // start opens the single run. Both yield the same top-level persist fields
      // (`run`/`bankRef`/`itemsAnswered`) plus the render-safe first item, so the
      // presentation pipeline and the insert transaction below are unchanged.
      const exposureSeed = randomUUID();
      let startPersist: SerializedServerSession & { discovery?: DiscoveryBundleState };
      let item: RenderSafeItem | null;
      let done: boolean;
      if (isDiscovery) {
        const r = startDiscoveryBundle({
          snapshot,
          bp: DISCOVERY_COVERAGE_BLUEPRINT_V1,
          priorTheta,
          readingDifficulty,
          exposureSeed,
        });
        startPersist = { run: r.run, bankRef: r.bankRef, itemsAnswered: r.itemsAnswered, discovery: r.discovery };
        item = r.item;
        done = r.done;
      } else {
        const r = startServerSession({
          snapshot,
          priorTheta,
          readingDifficulty,
          // GL-A5-2: one exposure seed per run, persisted with the session so
          // resume replays identically while runs spread item exposure.
          exposureSeed,
        });
        startPersist = serializeServerSession(r.session);
        item = r.item;
        done = r.done;
      }

      // ─────────────────────────────────────────────────────────────────
      // ITEM PRESENTATION PIPELINE (ADR 0014 Decision 5). The runner's
      // blueprint selection is untouched (theta/IRT/stopping unchanged);
      // what varies by AIVO_BASELINE_ITEM_MODE is the PRESENTATION surface
      // and its frozen provenance instance. The ai-svc call happens BEFORE
      // the transaction; the instance write + source event ride INSIDE it.
      // llm_required failure ⇒ typed resumable 503, NO session row.
      // ─────────────────────────────────────────────────────────────────
      const itemMode = baselineItemMode(process.env);
      let firstServing: PreparedServing | null = null;
      let firstInstanceId: string | null = null;
      if (item) {
        const blueprint = resolveItem(snapshot, item.servedActivityId);
        if (!blueprint) {
          assessmentRouteLog.logger.error({ item_id: item.servedActivityId }, "baseline_start_blueprint_missing");
          return reply.status(409).send({ error: "bank_integrity_error" });
        }
        try {
          firstServing = await prepareItemServing(db, {
            mode: itemMode,
            learner: {
              id: learner.id,
              tenantId: learner.tenantId ?? null,
              gradeLevel: bankParams.gradeBand,
              functioningLevel: learner.functioningLevel ?? null,
              communicationMode: learner.communicationMode ?? null,
            },
            snapshot,
            item: blueprint,
            renderItem: item,
            sessionId: null,
            readingSupport: readingDifficulty,
            accessPlan: presentationAccessPlan(accessContext),
            log: assessmentRouteLog.logger,
          });
        } catch (err: any) {
          if (err instanceof BaselineItemGenerationUnavailableError) {
            // llm_required: no bank substitution EVER. No session row was
            // created — the start is safely retryable ("preparing").
            return reply.status(503).send({ ...ITEM_UNAVAILABLE_503, reason: err.reason });
          }
          throw err;
        }
        firstServing = applyReadAloudSuppression(firstServing, {
          readAloudRequested,
          refuses: (construct) => constructRefuses(construct, "readAloud"),
        });
        firstInstanceId = randomUUID();
      }

      if (personalization) {
        // Uncalibrated pool items are pinned in the snapshot (held for
        // offline calibration) but structurally excluded from serving and
        // theta by bankBaselineItems — count the exclusion for observability.
        baselineUncalibratedExcludedTotal.increment(uncalibratedItemCount(snapshot), { surface: "baseline_start" });
      }
      const state: PersistedState = {
        ...startPersist,
        ...(prepared ? { preparation: prepared.scope } : {}),
        bankParams,
        ...(accessPreferences ? { accessPreferences } : {}),
        accessContext,
        ...(admittedModeState ? { admittedModeState } : {}),
        readAloudRequested,
        ...(personalizationFallbackReason ? { personalizationFallbackReason } : {}),
        ...(personalization
          ? {
              personalization,
              generatedBank: {
                bankId: snapshot.bankId,
                bankVersion: snapshot.bankVersion,
                contentLanguage: snapshot.contentLanguage,
                items: snapshot.items,
              },
            }
          : {}),
        servedCount: firstServing ? 1 : 0,
        servedInstance:
          firstServing && firstInstanceId && item
            ? {
                id: firstInstanceId,
                sequence: 0,
                itemId: item.servedActivityId,
                payloadHash: firstServing.payloadHash,
              }
            : null,
      };
      // Session creation is ATOMIC with its policy pin, the start snapshot,
      // and the baseline.started outbox event: the session pins the ACTIVE
      // requirement set (finalize re-evaluates the PIN, not whatever is
      // active by then), the snapshot records the gate decision this start
      // was actually made on, and the durable event exists iff the session
      // committed.
      const startedAt = new Date();
      const row = await db.transaction(async (tx: any) => {
        // Consent was evaluated by the readiness load above; it is read again
        // HERE, under the consent gate lock, so a withdrawal that committed in
        // between refuses the start instead of racing it.
        await assertConsentForCollection(tx, learner);
        // A prepared run freezes its round's manifest atomically with the
        // session; a round that changed since it was read refuses (retryable).
        if (prepared) await preparationStart(tx, learner, prepared.scope, true, prepared);
        const [session] = await tx
          .insert(adaptiveBaselineSessions)
          .values({
            tenantId: learner.tenantId,
            learnerId: learner.id,
            // A run with nothing to serve has complete (empty) responses: it
            // awaits its finalize like any other finished run.
            status: done ? "awaiting_finalization" : "in_progress",
            ...(done ? { completedAt: startedAt } : {}),
            state,
            requirementSetId: readinessCtx.set.id,
            requirementSetVersion: readinessCtx.set.version,
            policyHash: readinessCtx.set.policyHash,
            // Who opened the run, under which assessment capability.
            startedByActorId: authority.actorId,
            startedByCapability: authority.capability,
            ...(body.learnerAssent?.given === true
              ? { learnerAssentAt: startedAt, learnerAssentCapability: authority.capability }
              : {}),
          })
          .returning();
        // Frozen serving instance + mandatory source event, atomic with the
        // session row (a payload can never reach a learner without its
        // frozen provenance row — ADR 0014 Decision 5).
        if (firstServing && firstInstanceId) {
          await freezeAndServeInstance(tx, {
            learner: { id: learner.id, tenantId: learner.tenantId },
            sessionId: session.id,
            sequence: 0,
            bankRef: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
            serving: firstServing,
            instanceId: firstInstanceId,
          });
        }
        const startSnap = await persistReadinessSnapshot(tx, {
          learner,
          readiness: readinessCtx.readiness,
          trigger: "baseline_start",
          sessionId: session.id,
        });
        // Four-area Discovery: persist the bundle's coverage on the session row
        // in the SAME transaction as its state (contract §6). `bundleId` is the
        // just-created session id.
        let startCoverage: DiscoveryBundleCoverage | null = null;
        if (isDiscovery && startPersist.discovery) {
          startCoverage = await resolveBundleCoverage(tx, {
            learnerId: learner.id,
            bundleId: session.id,
            snapshot,
            discovery: startPersist.discovery,
            gradeBand: bankParams.gradeBand,
            finalized: false,
            evaluatedAt: new Date().toISOString(),
            estimator: configuredServingEstimator(),
          });
        }
        await tx
          .update(adaptiveBaselineSessions)
          .set({
            readinessSnapshotId: startSnap.id,
            ...(isDiscovery
              ? {
                  coverage: startCoverage,
                  coverageBlueprintVersion: DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
                }
              : {}),
          })
          .where(eq(adaptiveBaselineSessions.id, session.id));
        const startedPayload: BaselineLifecyclePayload = {
          learnerId: learner.id,
          sessionId: session.id,
          requirementSetId: readinessCtx.set.id,
          requirementSetVersion: readinessCtx.set.version,
          policyHash: readinessCtx.set.policyHash,
          readinessSnapshotId: startSnap.id,
        };
        await enqueueAdaptiveEvent(tx, {
          tenantId: learner.tenantId,
          learnerId: learner.id,
          eventType: EVENTS.BASELINE_STARTED,
          aggregateType: "adaptive_baseline_session",
          aggregateId: session.id,
          payload: startedPayload as unknown as Record<string, unknown>,
          sourceService: "assessment-svc",
          audience: "brain-svc",
          targetPath: BRAIN_READINESS_RECHECK_PATH,
          idempotencyKey: `baseline_started:${session.id}`,
        });
        return { ...session, readinessSnapshotId: startSnap.id, discoveryCoverage: startCoverage };
      }).catch((err: unknown) => {
        // A concurrent start for the same learner committed its unfinished
        // run first (the one-unfinished-run index refused this one; the
        // whole transaction — instance, snapshot, outbox event — rolled
        // back): resume the winner below instead of opening a second bundle.
        if (err instanceof PrelearnerError) return "preparation_changed" as const;
        if (isOneInProgressViolation(err)) return null;
        // Consent was withdrawn between the readiness load and the insert:
        // nothing was written, no run exists.
        if (err instanceof GuardianConsentNotEffectiveError) return "consent_required" as const;
        throw err;
      });
      if (row === "preparation_changed") {
        // The round moved between the read and the insert (a new request or
        // submission). Nothing was written; the next /start re-reads it and
        // either uses the round or starts without it. Never a readiness gate.
        return reply.status(409).send({
          error: "baseline_preparation_changed",
          code: "baseline_preparation_changed",
          retryable: true,
        });
      }
      if (row === "consent_required") {
        baselineReadinessBlockedTotal.increment(1, { reason: READINESS_BLOCKER_CODES.guardianConsent });
        return reply.status(409).send(consentRequiredBody(null));
      }
      if (row === null) {
        const winner = await serveUnfinished({ abandonUnresumable: false });
        if (winner) return reply.status(winner.status).send(winner.body);
        return reply.status(409).send({
          error: "baseline_session_in_progress",
          code: "baseline_session_in_progress",
          retryable: true,
        });
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_STARTED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          bankId: snapshot.bankId,
          bankVersion: snapshot.bankVersion,
          itemPoolSnapshotHash: snapshot.itemPoolSnapshotHash,
          snapshotSource: personalization ? "llm_personalized" : "bank",
          itemMode,
          ...(personalizationFallbackReason
            ? { personalizationFallbackReason }
            : {}),
          ...(firstServing
            ? {
                firstItemSourceMode: firstServing.sourceMode,
                ...(firstServing.fallbackReason
                  ? { firstItemFallbackReason: firstServing.fallbackReason }
                  : {}),
              }
            : {}),
          ...(personalization
            ? {
                model: personalization.model,
                aiItemCount: personalization.aiItemCount,
                bankTopUpCount: personalization.bankTopUpCount,
                blockedBySafetyGate: personalization.blockedBySafetyGate,
                safetyEvaluated: personalization.safetyEvaluated,
                scoredEligible: personalization.scoredEligible,
                uncalibratedExcludedFromTheta: uncalibratedItemCount(snapshot),
              }
            : {}),
        },
      });

      return reply.send({
        sessionId: row.id,
        bank: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
        accessContext:presentationOnly(accessContext),
        // The capability this session acts under and how answers it sends
        // are recorded: only a learner session is verified learner
        // performance; an adult session is adult-mediated.
        authority: { capability: authority.capability, performance: authority.performance },
        // True when the run opened with nothing to serve: the next call is
        // POST /finalize for this session.
        ...(done ? { awaitingFinalization: true } : {}),
        // Session-level source disclosure (WS4): what the scored pool
        // actually is, whether any AI-generated items exist in the snapshot,
        // and — when personalization was requested but refused/failed — the
        // typed reason. The client may not claim "AI-personalized baseline"
        // unless this block supports it; a reviewed-bank serve is an
        // adaptive baseline, not an AI-generated one.
        personalization: {
          poolSource: personalization ? "llm_personalized_uncalibrated_held" : "reviewed_bank",
          scoredSource: "reviewed_bank",
          aiItemCount: personalization?.aiItemCount ?? 0,
          bankTopUpCount: personalization?.bankTopUpCount ?? 0,
          uncalibratedExcludedFromTheta: personalization ? uncalibratedItemCount(snapshot) : 0,
          ...(personalizationFallbackReason
            ? { fallbackReason: personalizationFallbackReason }
            : {}),
        },
        // Render-safe only. Instance-tracked servings carry the frozen
        // payload plus servedItemId (the instance id /respond must echo)
        // and the honest sourceMode.
        item:
          firstServing && firstInstanceId
            ? servedWireItem(
                firstServing.payload,
                firstInstanceId,
                firstServing.sourceMode,
                itemMode,
                0,
              )
            : item,
        done,
        // K-T4: the language each subject is measured in, and why a subject
        // runs in English when the learner's language was asked for.
        placementLanguage: placementLanguageResult(bankParams.placementLanguage, measuredInLanguageBySubject(snapshot)),
        // Four-area Discovery: the bundle's four-area coverage (contracts
        // DiscoveryBundleCoverage). Absent on a legacy session.
        ...((row as { discoveryCoverage?: DiscoveryBundleCoverage | null }).discoveryCoverage
          ? { discovery: (row as { discoveryCoverage?: DiscoveryBundleCoverage | null }).discoveryCoverage }
          : {}),
      });
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/respond
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/respond",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId", "servedActivityId"],
          properties: {
            sessionId: { type: "string" },
            servedActivityId: { type: "string" },
            // The client's id for THIS answer attempt (one per tap, reused on
            // a retry of the same request). An answer that committed but
            // whose response was lost replays its outcome when the retry
            // carries the same id, instead of being refused as stale. It is
            // never a way to change an answer: nothing is re-scored.
            operationId: { type: "string", minLength: 8, maxLength: 64, pattern: "^[A-Za-z0-9._:-]+$" },
            // Frozen-instance id (RenderItem.servedItemId) — REQUIRED whenever
            // the session state pinned a served instance (every session started
            // since ADR 0014 Decision 5 landed). Legacy in-flight sessions,
            // whose items never carried one, keep the pre-instance path.
            servedItemId: { type: "string" },
            // Raw learner response (choice token / object). NEVER a correctness
            // flag. Required unless `skipped` is true.
            response: {},
            // Any number is accepted and normalised in the handler
            // (normalizeResponseTimeMs): whole milliseconds within a day, or
            // no timing. See effectiveResponseTimeMs below.
            responseTimeMs: { type: "number" },
            // Marker that this answers a supported-retest serving; must match
            // the session's phase (the server rejects a mismatch).
            supported: { type: "boolean" },
            supportRendered: { type: "boolean" },
            supportUsed: { type: "boolean" },
            actualResponseMode: { type: "string" },
            consumedModality: {
              type: "string",
              enum: ["text", "audio", "visual", "interactive"],
            },
            telemetry: {
              type: "object",
              additionalProperties: true,
            },
            // "Skip this one" (ADR 0009 §4): recorded served-but-skipped with
            // ZERO measurement effect — never scored, never a wrong answer.
            skipped: { type: "boolean" },
            // Access barrier (shared invariant 4): the serving was confounded
            // by a barrier to access (device failure, AAC latency, sensory
            // regulation, …). Consumed with ZERO measurement effect, recorded
            // as an AccessBarrierEvent — never scored, never a wrong answer,
            // never the learner's own skip signal.
            accessBarrier: {
              type: "object",
              required: ["kind"],
              properties: {
                kind: { type: "string" },
                responseMode: { type: "string" },
                note: { type: "string" },
              },
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        sessionId: string;
        servedActivityId: string;
        operationId?: string;
        servedItemId?: string;
        response?: unknown;
        responseTimeMs?: number;
        supported?: boolean;
        supportRendered?: boolean;
        supportUsed?: boolean;
        actualResponseMode?: string;
        consumedModality?: "text" | "audio" | "visual" | "interactive";
        telemetry?: Record<string, unknown>;
        skipped?: boolean;
        accessBarrier?: { kind: string; responseMode?: string; note?: string };
      };
      if (!body.skipped && !body.accessBarrier && body.response === undefined) {
        return reply
          .status(400)
          .send({ error: "response is required unless skipped or accessBarrier is set" });
      }
      if (
        body.accessBarrier &&
        !(ACCESS_BARRIER_KINDS as readonly string[]).includes(body.accessBarrier.kind)
      ) {
        return reply.status(400).send({
          error: "unknown_barrier_kind",
          allowed: ACCESS_BARRIER_KINDS,
        });
      }

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      // Cross-learner session access is denied.
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }
      if((row.state as PersistedState)?.preparation && !await mayUseScopedRun(db,user,learner,(row.state as PersistedState).preparation!))return reply.code(403).send({error:"Access denied"});

      // LOST-RESPONSE REPLAY. The answer this request carries may already be
      // committed: the server answered and the response never arrived. When
      // the retry names the SAME operation id the answered serving recorded,
      // its outcome is replayed — the run's current pending item, or `done`
      // for the last answer — and nothing is scored again. A different (or
      // no) operation id on an answered serving is not a replay: it keeps the
      // typed refusals below.
      const replay = await replayAnsweredServing(db, row, body);
      if (replay) return reply.send(replay);

      // Only an IN-PROGRESS run takes answers, refused before any scoring or
      // serving work. A run awaiting finalization answers the typed
      // `baseline_awaiting_finalization` (the next call is /finalize). An
      // abandoned run (migration 0297's dedupe, or a /start that could not
      // resume it) is never re-opened: the state write below used to set it
      // back to in_progress — a stale resumable run, or, with the learner's
      // newer run in progress, a 500 on the one-in-progress index.
      if (row.status !== "in_progress") return sessionNotInProgress(reply, row.status, row.id);

      const persisted = row.state as PersistedState;
      /** The state version this answer is scored against (optimistic guard). */
      const readVersion: number = row.stateVersion ?? 0;
      const session = hydrateServerSession(persisted);
      // The run's PINNED bank. When it cannot be rebuilt — its version is no
      // longer servable here (withdrawn from review, absent), or no bank is —
      // the answer is refused with the same typed 409 /pause and /finalize
      // give, naming why; nothing is scored and the run stays resumable. This
      // rebuild used to sit outside any handler, so the refusal reached the
      // client as an untyped 500 (K12-7).
      let snapshot: BankSnapshot;
      try {
        snapshot = await resolveSessionSnapshot(db, learner.id, persisted);
      } catch (err: any) {
        const reason =
          err?.code === "bank_version_unavailable" || err?.code === "bank_unavailable" || err?.code === "bank_insufficient"
            ? (err.code as string)
            : null;
        if (reason === null) throw err;
        assessmentRouteLog.logger.error(
          { err_message: err?.message, session_id: row.id, reason },
          "baseline_respond_snapshot_failed",
        );
        return reply
          .status(409)
          .send({ error: "bank_integrity_error", code: "bank_integrity_error", reason, retryable: false });
      }

      // ─────────────────────────────────────────────────────────────────
      // FROZEN-INSTANCE ENFORCEMENT (ADR 0014 Decision 5). When the state
      // pinned a served instance, /respond MUST echo its id; the answer spec
      // stays server-resolved from the bank snapshot (scoreResponse below —
      // measurement untouched). Legacy sessions (no servedCount in state)
      // keep the pre-instance answer path unchanged.
      // ─────────────────────────────────────────────────────────────────
      const instanceTracked = typeof persisted.servedCount === "number";
      const pinned = instanceTracked ? (persisted.servedInstance ?? null) : null;
      let pinnedRow: any = null;
      if (pinned) {
        if (!body.servedItemId) {
          return reply.status(400).send({
            error: "served_item_id_required",
            message: "This session serves frozen item instances; echo item.servedItemId.",
          });
        }
        const [inst] = await db
          .select()
          .from(baselineGeneratedItems)
          .where(eq(baselineGeneratedItems.id, body.servedItemId))
          .limit(1);
        if (!inst) {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(404).send({ error: "served_item_not_found" });
        }
        if (inst.sessionId !== row.id || inst.learnerId !== learner.id) {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(403).send({ error: "served_item_wrong_session" });
        }
        if (
          inst.id !== pinned.id ||
          inst.status !== "served" ||
          inst.sequence !== pinned.sequence ||
          inst.blueprintItemKey !== body.servedActivityId
        ) {
          // Stale / duplicate / already-answered serving.
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(409).send({ error: "stale_served_item" });
        }
        // The frozen payload is the tamper boundary: the stored hash must
        // still match the stored payload (and the pin taken at serve time).
        if (
          hashPayload(inst.generatedPayload) !== inst.payloadHash ||
          inst.payloadHash !== pinned.payloadHash
        ) {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(409).send({ error: "served_item_integrity" });
        }
        pinnedRow = inst;
      }

      // Four-area Discovery bundles route the answer to the CURRENT section's
      // run (SEL answers stay UNSCORED and never touch a subject θ); legacy
      // sessions keep the single-run path. Both normalize to the same shape so
      // the presentation pipeline, the state write and the transaction below are
      // unchanged. `sectionCompleted` / `offerBreak` ride only on Discovery.
      const isDisc = isDiscoveryBundle(persisted);
      // The time is client telemetry and never part of scoring, so an
      // unusable value is not a reason to refuse the answer (a client with a
      // faulty clock would be refused on every retry and the learner could
      // not move on). It is recorded as a whole number of milliseconds, or
      // as no timing at all. The foreground time wins when usable, as before.
      const effectiveResponseTimeMs =
        normalizeResponseTimeMs(body.telemetry?.foregroundExposureMs) ??
        normalizeResponseTimeMs(body.responseTimeMs) ??
        undefined;
      const supportRendered =
        typeof body.supportRendered === "boolean"
          ? body.supportRendered
          : typeof body.telemetry?.supportRendered === "boolean"
            ? body.telemetry.supportRendered
            : undefined;
      const supportUsed =
        typeof body.supportUsed === "boolean"
          ? body.supportUsed
          : typeof body.telemetry?.supportUsed === "boolean"
            ? body.telemetry.supportUsed
            : undefined;
      const actualResponseMode =
        typeof body.actualResponseMode === "string"
          ? body.actualResponseMode
          : typeof body.telemetry?.actualResponseMode === "string"
            ? body.telemetry.actualResponseMode
            : undefined;
      let norm: {
        item: RenderSafeItem | null;
        done: boolean;
        itemsAnswered: number;
        skipped: boolean;
        phase: string;
        earlyDone: boolean;
        persist: SerializedServerSession & { discovery?: DiscoveryBundleState };
        sectionCompleted: boolean;
        offerBreak: boolean;
      };
      try {
        if (isDisc) {
          const o = submitDiscoveryResponse({
            discovery: persisted.discovery!,
            bankRef: persisted.bankRef,
            itemsAnswered: persisted.itemsAnswered,
            snapshot,
            bp: DISCOVERY_COVERAGE_BLUEPRINT_V1,
            servedActivityId: body.servedActivityId,
            response: body.response,
            responseTimeMs: effectiveResponseTimeMs,
            supported: body.supported,
            supportRendered,
            supportUsed,
            actualResponseMode,
            telemetry: body.telemetry as any,
            skipped: body.skipped,
            accessBarrier: body.accessBarrier ? { kind: body.accessBarrier.kind } : undefined,
          });
          if (!o.ok) return reply.status(409).send({ error: "response_rejected", reason: o.reason });
          norm = {
            item: o.item,
            done: o.done,
            itemsAnswered: o.itemsAnswered,
            skipped: o.skipped,
            phase: o.phase,
            earlyDone: o.earlyDone,
            persist: { run: o.run, bankRef: o.bankRef, itemsAnswered: o.itemsAnswered, discovery: o.discovery },
            sectionCompleted: o.sectionCompleted,
            offerBreak: o.offerBreak,
          };
        } else {
          const o = submitServerResponse({
            session,
            snapshot,
            servedActivityId: body.servedActivityId,
            response: body.response,
            responseTimeMs: effectiveResponseTimeMs,
            supported: body.supported,
            supportRendered,
            supportUsed,
            actualResponseMode,
            telemetry: body.telemetry as any,
            skipped: body.skipped,
            accessBarrier: body.accessBarrier ? { kind: body.accessBarrier.kind } : undefined,
          });
          if (!o.ok) return reply.status(409).send({ error: "response_rejected", reason: o.reason });
          norm = {
            item: o.item,
            done: o.done,
            itemsAnswered: o.itemsAnswered,
            skipped: o.skipped,
            phase: o.phase,
            earlyDone: o.earlyDone,
            persist: serializeServerSession(o.session),
            sectionCompleted: false,
            offerBreak: false,
          };
        }
      } catch (err: any) {
        // Snapshot drift / render-safety violation — fail closed.
        assessmentRouteLog.logger.error({ err_message: err?.message }, "baseline_respond_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }

      // Rebuild the persisted state from the new run state, carrying forward
      // every start-time field. accessPreferences and accessContext MUST be
      // preserved here: this runs on every answer, so dropping them would
      // erase the learner's access choices (and the adult-evidence provenance)
      // on their first response and leave finalize composing the profile from
      // neutral defaults again.
      // Next serving through the presentation pipeline (instance-tracked
      // sessions only). The ai-svc call happens BEFORE the commit: under
      // llm_required a generation failure answers a typed resumable 503 and
      // NOTHING is committed — the learner's answer is not lost silently,
      // the client retries the identical /respond, and the reviewed bank is
      // never substituted.
      const itemMode = baselineItemMode(process.env);
      let nextServing: PreparedServing | null = null;
      let nextInstanceId: string | null = null;
      if (instanceTracked && norm.item && !norm.done) {
        const blueprint = resolveItem(snapshot, norm.item.servedActivityId);
        if (!blueprint) {
          assessmentRouteLog.logger.error(
            { item_id: norm.item.servedActivityId },
            "baseline_respond_blueprint_missing",
          );
          return reply.status(409).send({ error: "bank_integrity_error" });
        }
        try {
          nextServing = await prepareItemServing(db, {
            mode: itemMode,
            learner: {
              id: learner.id,
              tenantId: learner.tenantId ?? null,
              gradeLevel: persisted.bankParams?.gradeBand ?? learner.gradeLevel ?? null,
              functioningLevel: learner.functioningLevel ?? null,
              communicationMode: learner.communicationMode ?? null,
            },
            snapshot,
            item: blueprint,
            renderItem: norm.item as RenderSafeItem,
            sessionId: row.id,
            readingSupport: session.run.state.readingDifficulty === true,
            accessPlan: presentationAccessPlan(persisted.accessContext),
            log: assessmentRouteLog.logger,
          });
        } catch (err: any) {
          if (err instanceof BaselineItemGenerationUnavailableError) {
            return reply.status(503).send({ ...ITEM_UNAVAILABLE_503, reason: err.reason });
          }
          throw err;
        }
        // B14: same construct rule as start, from the run's persisted choice
        // (legacy sessions without the field derive it from the preferences).
        nextServing = applyReadAloudSuppression(nextServing, {
          readAloudRequested:
            persisted.readAloudRequested ??
            (persisted.accessPreferences?.readAloud !== undefined
              ? persisted.accessPreferences.readAloud !== "off"
              : persisted.accessContext?.requiresReadAloud === true),
          refuses: (construct) => constructRefuses(construct, "readAloud"),
        });
        nextInstanceId = randomUUID();
      }

      const nextState: PersistedState = {
        ...norm.persist,
        ...(persisted.preparation?{preparation:persisted.preparation}:{}),
        bankParams: persisted.bankParams,
        ...(persisted.accessPreferences ? { accessPreferences: persisted.accessPreferences } : {}),
        ...(persisted.accessContext ? { accessContext: persisted.accessContext } : {}),
        ...(persisted.admittedModeState ? { admittedModeState: persisted.admittedModeState } : {}),
        ...(persisted.readAloudRequested !== undefined ? { readAloudRequested: persisted.readAloudRequested } : {}),
        // The LLM-personalized pool must survive every state rewrite: it
        // cannot be rebuilt from bankParams, so dropping it here would flip
        // the session onto the static bank at the next request and fail the
        // pinned-snapshot verification (bank_snapshot_mismatch → abandoned).
        ...(persisted.generatedBank ? { generatedBank: persisted.generatedBank } : {}),
        ...(persisted.personalization ? { personalization: persisted.personalization } : {}),
        ...(instanceTracked
          ? {
              servedCount: (persisted.servedCount ?? 0) + (nextServing ? 1 : 0),
              servedInstance:
                nextServing && nextInstanceId && norm.item
                  ? {
                      id: nextInstanceId,
                      sequence: persisted.servedCount ?? 0,
                      itemId: norm.item.servedActivityId,
                      payloadHash: nextServing.payloadHash,
                    }
                  : null,
            }
          : {}),
      };

      // Four-area Discovery: recompute the bundle's coverage from the new state
      // and persist it in the SAME transaction as the state (contract §6).
      let respondCoverage: DiscoveryBundleCoverage | null = null;
      if (isDisc && norm.persist.discovery) {
        try {
          respondCoverage = await resolveBundleCoverage(db, {
            learnerId: learner.id,
            bundleId: row.id,
            snapshot,
            discovery: norm.persist.discovery,
            gradeBand: persisted.bankParams?.gradeBand ?? learner.gradeLevel ?? null,
            finalized: false,
            evaluatedAt: new Date().toISOString(),
            estimator: configuredServingEstimator(),
          });
        } catch (err: any) {
          assessmentRouteLog.logger.warn({ err_message: err?.message, sessionId: row.id }, "baseline_discovery_coverage_failed");
        }
      }

      // ONE transaction: the answered-instance terminal transition, the next
      // frozen serving (+ its mandatory source event), and the session state
      // all commit together with the server-side scoring result.
      try {
        await db.transaction(async (tx: any) => {
          // CONSENT, rechecked on EVERY answer under the consent gate lock,
          // before anything is written: a withdrawal either committed first
          // (this answer is refused and nothing of it is kept) or commits
          // after this transaction does.
          await assertConsentForCollection(tx, learner);
          if (pinnedRow) {
            const updated = await tx
              .update(baselineGeneratedItems)
              .set({
                status: "answered",
                answeredAt: new Date(),
                // Who sent this answer and under which capability. Only
                // `learner_self` is verified learner performance; any other
                // capability is an adult session mediating the run.
                answeredByActorId: authority.actorId,
                answeredCapability: authority.capability,
                ...(body.operationId ? { answerOperationId: body.operationId } : {}),
              })
              .where(
                and(
                  eq(baselineGeneratedItems.id, pinnedRow.id),
                  eq(baselineGeneratedItems.status, "served"),
                ),
              )
              .returning({ id: baselineGeneratedItems.id });
            if (updated.length === 0) {
              // A concurrent respond won the race — answered is terminal.
              const staleErr: any = new Error("stale_served_item");
              staleErr.code = "stale_served_item";
              throw staleErr;
            }
          }
          if (nextServing && nextInstanceId) {
            await freezeAndServeInstance(tx, {
              learner: { id: learner.id, tenantId: learner.tenantId },
              sessionId: row.id,
              sequence: persisted.servedCount ?? 0,
              bankRef: { bankId: snapshot.bankId, bankVersion: snapshot.bankVersion },
              serving: nextServing,
              instanceId: nextInstanceId,
            });
          }
          // Only while still in progress: a concurrent /start may have
          // abandoned the run (or a concurrent answer completed it) since it
          // was read above. Nothing of this answer commits then.
          const written = await tx
            .update(adaptiveBaselineSessions)
            .set({
              state: nextState,
              // The LAST answer does not complete the run: every response is
              // saved and no revision exists yet, so the run AWAITS its
              // finalize. Only /finalize (or the reconciliation worker)
              // completes it, and /start keeps returning it until then.
              status: norm.done ? "awaiting_finalization" : "in_progress",
              completedAt: norm.done ? new Date() : null,
              updatedAt: new Date(),
              stateVersion: readVersion + 1,
              // A permitted answer lifts a hold left by an earlier refusal.
              collectionHoldReason: null,
              collectionHoldAt: null,
              // Discovery coverage + break count persist with the state. A
              // legacy session leaves these untouched.
              ...(isDisc && norm.persist.discovery
                ? {
                    coverage: respondCoverage,
                    coverageBlueprintVersion: DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
                    breaksTaken: norm.persist.discovery.breaksTaken,
                  }
                : {}),
            })
            .where(
              and(
                eq(adaptiveBaselineSessions.id, row.id),
                eq(adaptiveBaselineSessions.status, "in_progress"),
                // Optimistic concurrency: the state this answer was scored
                // against is still the row's state. A pause, another tab's
                // answer or a finalize that moved it refuses this write.
                eq(adaptiveBaselineSessions.stateVersion, readVersion),
              ),
            )
            .returning({ id: adaptiveBaselineSessions.id });
          if (written.length === 0) {
            const [current] = await tx
              .select({ status: adaptiveBaselineSessions.status })
              .from(adaptiveBaselineSessions)
              .where(eq(adaptiveBaselineSessions.id, row.id))
              .limit(1);
            if (current?.status === "in_progress") throw new BaselineStateConflictError();
            const notInProgressErr: any = new Error(SESSION_NOT_IN_PROGRESS);
            notInProgressErr.code = SESSION_NOT_IN_PROGRESS;
            throw notInProgressErr;
          }
          // Invariant 4: the barrier's durable record commits WITH the
          // session state that excluded the serving — never separately.
          if (body.accessBarrier) {
            await tx.insert(accessBarrierEvents).values({
              tenantId: learner.tenantId ?? "unscoped",
              learnerId: learner.id,
              sessionId: row.id,
              sourceContext: "baseline_run",
              barrierKind: body.accessBarrier.kind,
              responseMode: body.accessBarrier.responseMode ?? null,
              excludedEvidenceIds: [body.servedActivityId],
              note: body.accessBarrier.note ?? null,
              occurredAt: new Date(),
            });
          }
        });
      } catch (err: any) {
        if (err instanceof GuardianConsentNotEffectiveError) {
          // Nothing of this answer was kept. The run is parked: every earlier
          // response stays exactly as it is, and no stale client can score
          // another until an adult records consent again.
          await parkForConsent(db, row.id);
          await emitAssessmentAudit({
            db,
            request: req,
            eventType: "BASELINE_COLLECTION_PARKED",
            tenantId: learner.tenantId ?? null,
            learnerId: learner.id,
            resourceId: row.id,
            resourceType: "adaptive_baseline_session",
            details: { reason: "guardian_consent_not_effective", on: "respond" },
          });
          return reply.status(409).send(consentRequiredBody(row.id));
        }
        if (err?.code === "stale_served_item") {
          assessmentGenerationFailureTotal.increment(1, { gate: "answer_verification" });
          return reply.status(409).send({ error: "stale_served_item" });
        }
        if (err instanceof BaselineStateConflictError) {
          // The run moved (a pause, another tab) since this answer was read.
          // Nothing was written; POST /start re-serves the current item.
          return reply.status(409).send({
            error: BASELINE_STATE_CONFLICT,
            code: BASELINE_STATE_CONFLICT,
            retryable: true,
            action: "resume",
            sessionId: row.id,
          });
        }
        if (err?.code === SESSION_NOT_IN_PROGRESS) {
          const [current] = await db
            .select({ status: adaptiveBaselineSessions.status })
            .from(adaptiveBaselineSessions)
            .where(eq(adaptiveBaselineSessions.id, row.id))
            .limit(1);
          return sessionNotInProgress(reply, current?.status ?? null, row.id);
        }
        throw err;
      }

      // Audit the sensitive write (§18). Metadata only — no response content
      // or correctness is recorded in the trail.
      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_PROGRESS",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          itemsAnswered: norm.itemsAnswered,
          done: norm.done,
          skipped: norm.skipped,
          earlyDone: norm.earlyDone,
        },
      });

      // LJ WS3 / C-A5: the learner's own skips in a row after this answer
      // (access barriers are transparent to the count, as in the stop rule).
      // When one more skip would end the run, say so BEFORE it fires, so the
      // client can warn instead of ending the run without notice.
      const runAfter = (norm.persist as { run?: unknown }).run as BaselineState | undefined;
      const skipsInARow = !norm.done && Array.isArray(runAfter?.administered) ? trailingSkipStreak(runAfter!) : 0;
      const skipWarning =
        skipsInARow > 0 && skipsInARow === SKIP_STREAK_STOP - 1
          ? { skipsInARow, endsRunAfter: SKIP_STREAK_STOP - skipsInARow }
          : null;

      return reply.send({
        // Render-safe only (null when done). Instance-tracked servings carry
        // the frozen payload + servedItemId + honest sourceMode.
        item:
          nextServing && nextInstanceId
            ? servedWireItem(
                nextServing.payload,
                nextInstanceId,
                nextServing.sourceMode,
                itemMode,
                persisted.servedCount ?? 0,
              )
            : norm.item,
        done: norm.done,
        // The run this answer belongs to and its state version after it.
        sessionId: row.id,
        stateVersion: readVersion + 1,
        // On the last answer the run awaits its finalize: every response is
        // saved, no profile exists yet for it, and POST /finalize is next.
        ...(norm.done ? { awaitingFinalization: true } : {}),
        itemsAnswered: norm.itemsAnswered,
        skipped: norm.skipped,
        // Dynamic-assessment phase AFTER this answer; when it flips to
        // "supported_retest" the item above carries its support prompt.
        phase: norm.phase,
        // The run ended because the learner said "not sure yet" twice in a
        // row — "we have what we need at this level". The client owes that a
        // DISTINCT completion state ("That's plenty — thank you!"), never the
        // ordinary "all done" copy, which would read as if the skips had been
        // measured. False for every other ending, bank exhaustion included.
        earlyDone: norm.earlyDone,
        // C-A5: `{ skipsInARow, endsRunAfter }` when the next skip would end
        // the run; null otherwise. Access barriers never count toward it.
        skipWarning,
        // Four-area Discovery additive fields. `sectionCompleted` flags a
        // section boundary on this answer, `offerBreak` invites a calm pause at
        // it (the client keeps its own every-5), and `discovery` is the bundle's
        // four-area coverage. Absent on a legacy session.
        ...(isDisc
          ? {
              sectionCompleted: norm.sectionCompleted,
              offerBreak: norm.offerBreak,
              ...(respondCoverage ? { discovery: respondCoverage } : {}),
            }
          : {}),
      });
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/finalize
  // ===================================================================
  app.post(
    "/api/baseline/:learnerId/finalize",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId"],
          properties: {
            sessionId: { type: "string" },
            // Learner voice + neutral session telemetry (ADR 0009 §2, design
            // `AivoBaselineStage` exit ticket). Self-report, never scored;
            // breaks are never a negative signal.
            exitTicket: {
              type: "object",
              properties: {
                feeling: { type: "string", enum: ["great", "okay", "tough"] },
                workedBest: { type: "array", items: { type: "string", maxLength: 60 }, maxItems: 6 },
                breaksTaken: { type: "integer", minimum: 0, maximum: 50 },
              },
            },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        sessionId: string;
        exitTicket?: { feeling?: string; workedBest?: string[]; breaksTaken?: number };
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }
      if((row.state as PersistedState)?.preparation && !await mayUseScopedRun(db,user,learner,(row.state as PersistedState).preparation!))return reply.code(403).send({error:"Access denied"});

      // The finalization itself lives in ONE idempotent service
      // (services/baseline-finalizer.ts) shared with the reconciliation
      // worker: replay for an already-finalized session, deterministic
      // re-score-free θ replay, named-stage observability, and the hard
      // profile-committed success invariant. This handler only maps the
      // typed outcome onto HTTP.
      const outcome = await finalizeBaselineSession({
        db,
        learner,
        row,
        estimator: configuredServingEstimator(),
        exitTicket: body.exitTicket,
        request: req as any,
        log: assessmentRouteLog.logger,
        requestId: (req as any).id ?? null,
        actor: authority,
      });
      switch (outcome.kind) {
        case "finalized":
        case "already_finalized": {
          // Four-area Discovery: attach the bundle's persisted coverage
          // (contracts DiscoveryBundleCoverage) to the finalize response. Read
          // from the row the finalizer just wrote so a mid-bundle finalize shows
          // the truth. Absent on a legacy session.
          let discovery: DiscoveryBundleCoverage | null = null;
          if (isDiscoveryBundle(row.state)) {
            const [finalRow] = await db
              .select({ coverage: adaptiveBaselineSessions.coverage })
              .from(adaptiveBaselineSessions)
              .where(eq(adaptiveBaselineSessions.id, row.id))
              .limit(1);
            discovery = (finalRow?.coverage as DiscoveryBundleCoverage | null) ?? null;
          }
          return reply.send(discovery ? { ...outcome.response, discovery } : outcome.response);
        }
        case "blocked":
          return reply.status(409).send({
            error: BASELINE_PREREQ_ERROR,
            code: BASELINE_PREREQ_ERROR,
            state: "pending_resolution",
            sessionId: row.id,
            readiness: outcome.readiness,
          });
        case "consent_required":
          // Guardian consent is not effective: nothing was derived, the run
          // is parked with every response preserved, and the SAME session
          // finalizes once an adult records consent.
          return reply.status(409).send(consentRequiredBody(row.id));
        case "not_finalizable":
          // Not this learner's unfinished run (abandoned / superseded): the
          // typed, non-retryable refusal /respond gives the same run. POST
          // /start returns the run that is current.
          return sessionNotInProgress(reply, outcome.status, row.id);
        case "bank_integrity":
          return reply.status(409).send({
            error: "bank_integrity_error",
            code: "bank_integrity_error",
            ref: outcome.ref,
          });
        case "grade_unresolvable":
          // Typed + recoverable, and the session was NOT finalized: set the
          // learner's enrolled grade, then retry this same session.
          return reply.status(409).send({
            error: BASELINE_GRADE_UNRESOLVABLE,
            code: BASELINE_GRADE_UNRESOLVABLE,
            retryable: true,
            ref: outcome.ref,
            message:
              "The learner's enrolled grade could not be resolved, so no learning profile can be anchored. Update the learner's grade and retry — every answer is preserved.",
          });
        case "failed":
          return reply.status(500).send({
            error: "finalize_failed",
            code: "finalize_failed",
            message:
              "Baseline finalization could not be committed; the session was not completed. Retry.",
            retryable: true,
            ref: outcome.ref,
          });
      }
    },
  );

  // ===================================================================
  // POST /api/baseline/:learnerId/pause  (four-area Discovery)
  // ===================================================================
  // Pause an in-progress Discovery bundle (a calm break, or "finish later").
  // Idempotent and NEVER scores: it only records the pause, bumps breaks_taken,
  // stamps paused_at, and re-persists coverage. `deferSection` advances past the
  // current section so the learner can continue with the rest. Decided by the
  // caller's run capability and consent-gated, like the other run writes; a
  // deferral that closes the last open section moves the run to awaiting
  // finalization.
  app.post(
    "/api/baseline/:learnerId/pause",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        body: {
          type: "object",
          required: ["sessionId", "reason"],
          properties: {
            sessionId: { type: "string" },
            reason: { type: "string", enum: ["break", "finish_later"] },
            deferSection: { type: "string", enum: [...DISCOVERY_SECTION_KEYS] },
          },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const body = req.body as {
        sessionId: string;
        reason: DiscoveryPauseReason;
        deferSection?: DiscoverySectionKey;
      };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);

      const [row] = await db
        .select()
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, body.sessionId))
        .limit(1);
      if (!row) return reply.status(404).send({ error: "Session not found" });
      if (row.learnerId !== learner.id) {
        return reply.status(403).send({ error: "Session does not belong to learner" });
      }
      if((row.state as PersistedState)?.preparation && !await mayUseScopedRun(db,user,learner,(row.state as PersistedState).preparation!))return reply.code(403).send({error:"Access denied"});
      if (row.status !== "in_progress") return sessionNotInProgress(reply, row.status, row.id);
      const persisted = row.state as PersistedState;
      /** The state version this pause was computed from (optimistic guard). */
      const readVersion: number = row.stateVersion ?? 0;
      if (!isDiscoveryBundle(persisted)) {
        // Pause is a four-area Discovery capability; a legacy single run has no
        // section boundaries to pause between.
        return reply.status(409).send({ error: "not_a_discovery_bundle", code: "not_a_discovery_bundle" });
      }

      let snapshot: BankSnapshot;
      try {
        snapshot = await resolveSessionSnapshot(db, learner.id, persisted);
      } catch (err: any) {
        assessmentRouteLog.logger.error({ err_message: err?.message }, "baseline_pause_snapshot_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }

      let outcome;
      try {
        outcome = pauseDiscoveryBundle({
          discovery: persisted.discovery,
          bankRef: persisted.bankRef,
          itemsAnswered: persisted.itemsAnswered,
          snapshot,
          bp: DISCOVERY_COVERAGE_BLUEPRINT_V1,
          reason: body.reason,
          deferSection: body.deferSection,
        });
      } catch (err: any) {
        assessmentRouteLog.logger.error({ err_message: err?.message }, "baseline_pause_failed");
        return reply.status(409).send({ error: "bank_integrity_error" });
      }

      const pauseCoverage = await resolveBundleCoverage(db, {
        learnerId: learner.id,
        bundleId: row.id,
        snapshot,
        discovery: outcome.discovery,
        gradeBand: persisted.bankParams?.gradeBand ?? learner.gradeLevel ?? null,
        finalized: false,
        evaluatedAt: new Date().toISOString(),
        estimator: configuredServingEstimator(),
      });

      const nextState: PersistedState = {
        ...persisted,
        run: outcome.run,
        itemsAnswered: outcome.itemsAnswered,
        discovery: outcome.discovery,
      };
      // Deferring the last open section leaves nothing to serve: the run's
      // responses are complete and it awaits its finalize. It used to stay
      // in_progress, and the next /start abandoned it — answers and all.
      const nothingLeft = outcome.discovery.current === null;
      const pausedAt = new Date();
      const pauseWrite: "written" | "consent_required" | "not_in_progress" | "conflict" = await db
        .transaction(async (tx: any) => {
          // A pause writes run state, so it is a discovery write like any
          // other: consent is rechecked under the gate lock first.
          await assertConsentForCollection(tx, learner);
          const written = await tx
            .update(adaptiveBaselineSessions)
            .set({
              state: nextState,
              coverage: pauseCoverage,
              coverageBlueprintVersion: DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
              breaksTaken: outcome.discovery.breaksTaken,
              pausedAt,
              updatedAt: pausedAt,
              stateVersion: readVersion + 1,
              collectionHoldReason: null,
              collectionHoldAt: null,
              ...(nothingLeft
                ? { status: "awaiting_finalization", completedAt: row.completedAt ?? pausedAt }
                : {}),
            })
            .where(
              and(
                eq(adaptiveBaselineSessions.id, row.id),
                eq(adaptiveBaselineSessions.status, "in_progress"),
                // Optimistic concurrency: an answer that committed after this
                // pause read the row is never overwritten by it.
                eq(adaptiveBaselineSessions.stateVersion, readVersion),
              ),
            )
            .returning({ id: adaptiveBaselineSessions.id });
          if (written.length === 0) {
            const [current] = await tx
              .select({ status: adaptiveBaselineSessions.status })
              .from(adaptiveBaselineSessions)
              .where(eq(adaptiveBaselineSessions.id, row.id))
              .limit(1);
            if (current?.status === "in_progress") throw new BaselineStateConflictError();
            const notInProgressErr: any = new Error(SESSION_NOT_IN_PROGRESS);
            notInProgressErr.code = SESSION_NOT_IN_PROGRESS;
            throw notInProgressErr;
          }
          return "written" as const;
        })
        .catch((err: any) => {
          if (err instanceof GuardianConsentNotEffectiveError) return "consent_required" as const;
          if (err instanceof BaselineStateConflictError) return "conflict" as const;
          if (err?.code === SESSION_NOT_IN_PROGRESS) return "not_in_progress" as const;
          throw err;
        });
      // A pause that did not commit is never answered as a pause.
      if (pauseWrite === "consent_required") {
        await parkForConsent(db, row.id);
        await emitAssessmentAudit({
          db,
          request: req,
          eventType: "BASELINE_COLLECTION_PARKED",
          tenantId: learner.tenantId ?? null,
          learnerId: learner.id,
          resourceId: row.id,
          resourceType: "adaptive_baseline_session",
          details: { reason: "guardian_consent_not_effective", on: "pause" },
        });
        return reply.status(409).send(consentRequiredBody(row.id));
      }
      if (pauseWrite === "conflict") {
        return reply.status(409).send({
          error: BASELINE_STATE_CONFLICT,
          code: BASELINE_STATE_CONFLICT,
          retryable: true,
          action: "resume",
          sessionId: row.id,
        });
      }
      if (pauseWrite === "not_in_progress") {
        const [current] = await db
          .select({ status: adaptiveBaselineSessions.status })
          .from(adaptiveBaselineSessions)
          .where(eq(adaptiveBaselineSessions.id, row.id))
          .limit(1);
        return sessionNotInProgress(reply, current?.status ?? null, row.id);
      }

      await emitAssessmentAudit({
        db,
        request: req,
        eventType: "BASELINE_ASSESSMENT_PAUSED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          reason: body.reason,
          deferSection: body.deferSection ?? null,
          paused: outcome.paused,
          breaksTaken: outcome.discovery.breaksTaken,
        },
      });

      return reply.send({
        sessionId: row.id,
        stateVersion: readVersion + 1,
        // False when the bundle was already paused (idempotent no-op).
        paused: outcome.paused,
        breaksTaken: outcome.discovery.breaksTaken,
        // True when the deferral closed the last open section: nothing is
        // left to answer and POST /finalize is next.
        ...(nothingLeft ? { awaitingFinalization: true } : {}),
        discovery: pauseCoverage,
      });
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/finalization
  // ===================================================================
  // The exact finalization status of one run, re-read from canonical rows: is
  // it still collecting, are its responses complete and pending, was its
  // finalize blocked or parked, or does a revision for THIS run exist. A
  // client that lost a finalize response reads this instead of guessing, and
  // never mistakes a prior governing profile for the new run's result — the
  // two are reported apart. `?sessionId=` names a run (it must be this
  // learner's); without it: the unfinished run, else the latest finished one.
  // Decided by the caller's run capability, like the writes it reports on.
  app.get(
    "/api/baseline/:learnerId/finalization",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
        querystring: {
          type: "object",
          properties: { sessionId: { type: "string", format: "uuid" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const { sessionId } = (req.query ?? {}) as { sessionId?: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);

      const row = await selectStatusSession(db, learner.id, sessionId);
      // A session id that is not this learner's answers like one that does
      // not exist.
      if (!row) return reply.status(404).send({ error: "no_baseline_session", code: "no_baseline_session" });
      if((row.state as PersistedState)?.preparation && !await mayUseScopedRun(db,user,learner,(row.state as PersistedState).preparation!))return reply.code(403).send({error:"Access denied"});
      return reply.send({ finalization: await readFinalizationStatus(db, learner, row) });
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/waiting
  // ===================================================================
  // The learner's NEUTRAL view of their warm-up: one state (ready to start,
  // in progress, finishing, waiting for a grown-up, all set) and whether they
  // can carry on. It carries no reason, blocker, requirement or adult — a
  // child is never shown that a consent is missing or which adult has not
  // finished something. Readable by the learner themself and by anyone who
  // may drive their run.
  app.get(
    "/api/baseline/:learnerId/waiting",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      // Preparation is optional: the projection says "startable" exactly when
      // /start would open a run, whatever state a preparation round is in.
      return reply.send(evaluateLearnerWaiting(await loadOnboardingProjection(db, { learner })));
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/state
  // ===================================================================
  // The run as ONE canonical state, in the vocabulary the clients asked for
  // (OD-2 §4): waiting | startable | in_progress | paused | ready_to_finalize
  // | finalize_blocked | finalized | reviewed | superseded. A view over the
  // onboarding projection's baselineRun block, so a runner no longer derives
  // the state from whichever start / respond / finalize response it saw.
  // Readable by the capabilities that may write a run; a learner session gets
  // the neutral view (no reason). `?sessionId=` asks about one session: a
  // session that is no longer the learner's run answers `superseded`.
  app.get(
    "/api/baseline/:learnerId/state",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string", format: "uuid" } },
        },
        querystring: {
          type: "object",
          properties: { sessionId: { type: "string", format: "uuid" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };
      const { sessionId } = (req.query ?? {}) as { sessionId?: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      const authority = await resolveBaselineRunAuthority(db, user, learner);
      if (!authority.allow) return sendRunAuthorityDenied(reply, authority);
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);

      const projection = await loadOnboardingProjection(db, { learner });
      let otherSession = null;
      if (sessionId && sessionId !== projection.baselineRun.run?.sessionId) {
        const row = await selectStatusSession(db, learner.id, sessionId);
        // A session id that is not this learner's answers like one that does
        // not exist.
        if (!row) return reply.status(404).send({ error: "no_baseline_session", code: "no_baseline_session" });
        otherSession = await readFinalizationStatus(db, learner, row);
      }
      return reply.send(
        evaluateDiscoveryState({
          projection,
          audience: authority.capability === "learner_self" ? "learner" : "adult",
          otherSession,
        }),
      );
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/discovery  (four-area Discovery)
  // ===================================================================
  // The learner's four-area Discovery coverage (contracts
  // DiscoveryBundleCoverage): NO levels, no psychometrics — safe for the learner
  // to read about their own progress (canAccessLearner; P05 hardens the adult
  // rules). Serves the in-progress bundle's stored coverage, else the latest
  // finalized revision's persisted coverage, else the contracts legacy-inference
  // rule over the governing revision's academic placements.
  app.get(
    "/api/baseline/:learnerId/discovery",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);

      // 1) The unfinished bundle (in progress, or awaiting its finalize): its
      // stored coverage (kept current on every write). An older revision's
      // coverage is never shown for a run that has replaced it.
      const inProgress = await findUnfinishedSession(db, learner.id);
      if (inProgress && isDiscoveryBundle(inProgress.state) && inProgress.coverage) {
        return reply.send({ discovery: inProgress.coverage as DiscoveryBundleCoverage });
      }

      // 2) Latest finalized revision's persisted coverage.
      const rev = await readLatestAdaptiveProfile(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId,
      });
      if (rev?.discoveryCoverage) {
        return reply.send({ discovery: rev.discoveryCoverage as DiscoveryBundleCoverage });
      }

      // 3) Legacy inference (the ONE contracts rule) over the governing
      // revision's academic placements, so a pre-sections learner still sees a
      // coherent four-area view.
      if (rev) {
        const placements = (rev.academicPlacements ?? {}) as Record<string, unknown>;
        const coverage = legacyInferredCoverage(Object.keys(placements), {
          bundleId: rev.sourceBaselineSessionId ?? `legacy:${rev.id}`,
          coverageBlueprintVersion: DISCOVERY_COVERAGE_BLUEPRINT_VERSION,
          coverageBlueprintHash: coverageBlueprintHash(DISCOVERY_COVERAGE_BLUEPRINT_V1),
          status: Object.keys(placements).length > 0 ? "complete" : "not_started",
          resumable: false,
          breaksTaken: 0,
          evaluatedAt:
            rev.createdAt instanceof Date ? rev.createdAt.toISOString() : (rev.createdAt as string),
          itemsNeeded: coverageItemsNeeded(DISCOVERY_COVERAGE_BLUEPRINT_V1),
        });
        return reply.send({ discovery: coverage });
      }

      return reply.status(404).send({ error: "no_discovery_bundle" });
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/placements  (BX02 item 4)
  // ===================================================================
  // One row per tutor subject: the per-subject starting level with its HONEST
  // status — placed (θ-measured band), insufficient_items / not_measured
  // (served at the enrolled grade, says so), observation (SEL/Speech governed
  // evidence, never a θ). The payload FX01's "Here is where you start" screen
  // and the parent brain-review read (contract frozen in IX01).
  app.get(
    "/api/baseline/:learnerId/placements",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      const learner = await loadLearner(db, learnerId);
      if (!learner) return learnerNotReachable(reply, user);
      if (!(await canAccessLearner(db, user, learner))) return reply.status(403).send({ error: "Access denied" });
      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);

      const [profileRow] = await db
        .select({
          subjectEstimates: learnerProfiles.subjectEstimates,
          baselineCompletedAt: learnerProfiles.baselineCompletedAt,
        })
        .from(learnerProfiles)
        .where(eq(learnerProfiles.learnerId, learner.id))
        .limit(1);
      const latestRev = await readLatestAdaptiveProfile(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId,
      });
      const coverageDetails = placementDetailsFromCoverage(latestRev?.discoveryCoverage ?? null);

      const alignment = (learner.curriculumAlignment ?? {}) as Record<string, unknown>;
      const levels =
        alignment.delivery_levels && typeof alignment.delivery_levels === "object"
          ? (alignment.delivery_levels as Record<string, unknown>)
          : {};
      const statuses =
        alignment.delivery_levels_status && typeof alignment.delivery_levels_status === "object"
          ? (alignment.delivery_levels_status as Record<string, unknown>)
          : {};
      const estimates = (profileRow?.subjectEstimates ?? {}) as Record<
        string,
        {
          basis?: string;
          standardError?: number | null;
          independentCount?: number;
          supportedCount?: number;
          floorBound?: boolean;
          ceilingBound?: boolean;
          converged?: boolean;
          distinctSkills?: number;
          sufficiency?: { level?: string; reasons?: readonly string[] } | null;
        }
      >;
      const gradeBand = typeof alignment.grade_band === "string" ? alignment.grade_band : learner.gradeLevel ?? null;
      // K1 (additive): the band the learner was MEASURED at — the PreK interim
      // writes PRE_K here while serving K — plus the per-subject status map,
      // the PreK → grade transition record and the placement's source.
      const measuredBand =
        typeof alignment.measured_band_extended === "string"
          ? alignment.measured_band_extended
          : typeof alignment.delivery_level === "string"
            ? alignment.delivery_level
            : gradeBand;
      const transition =
        alignment.prek_transition && typeof alignment.prek_transition === "object"
          ? (alignment.prek_transition as Record<string, unknown>)
          : null;
      const transitionedFromPreK =
        transition && typeof transition.at === "string"
          ? {
              at: transition.at,
              prekObservationStatuses:
                transition.prek_observation_statuses && typeof transition.prek_observation_statuses === "object"
                  ? (transition.prek_observation_statuses as Record<string, string>)
                  : {},
            }
          : null;
      const placementSource =
        typeof alignment.delivery_level_source === "string" ? alignment.delivery_level_source : null;

      const tutorFor = (key: string): string | null => {
        for (const [slug, subjects] of Object.entries(TUTOR_SUBJECTS)) {
          for (const s of subjects as readonly string[]) {
            if ((canonicalSubjectKey(s) ?? s) === key) return slug;
          }
        }
        return null;
      };
      const statusAndReasonFor = (key: string, nonAcademic: boolean) =>
        derivePlacementStatusAndReason({
          subjectKey: key,
          nonAcademic,
          alignment,
          estimate: estimates[key],
          coverageDetail: coverageDetails[key],
          baselineCompletedAt: profileRow?.baselineCompletedAt ?? null,
        });

      const placements = [
        ...ACADEMIC_PLACEMENT_SUBJECT_KEYS.map((key) => {
          const est = estimates[key];
          const { status, reason } = statusAndReasonFor(key, false);
          const confidence =
            (status === "sufficient" || status === "provisional") &&
            typeof est?.standardError === "number"
              ? Math.max(0, Math.min(1, 1 - est.standardError))
              : null;
          return {
            subjectKey: key,
            tutorSlug: tutorFor(key),
            status,
            reason,
            deliveryBand:
              status === "deferred"
                ? gradeBand
                : typeof levels[key] === "string"
                  ? (levels[key] as string)
                  : gradeBand,
            confidence,
            itemsSeen: (est?.independentCount ?? 0) + (est?.supportedCount ?? 0),
            // K-T4: the language this subject was measured in; null when it
            // was never measured or is deferred.
            measuredInLanguage:
              status === "not_measured" || status === "deferred"
                ? null
                : measuredInLanguageOf(est, true),
          };
        }),
        // SEL/Speech: never a band; observation when governed evidence exists.
        ...["social", "speech"].map((key) => {
          const { status, reason } = statusAndReasonFor(key, true);
          return {
            subjectKey: key,
            tutorSlug: tutorFor(key),
            status,
            reason,
            deliveryBand: null,
            confidence: null,
            itemsSeen: 0,
            // Never measured academically (no θ, no items in any language).
            measuredInLanguage: null,
          };
        }),
      ];

      const derivedByKey = new Map(placements.map((p) => [p.subjectKey, p.status]));
      const deliveryLevelsStatus: Record<string, string> = {};
      for (const [key, value] of Object.entries(statuses)) {
        if (typeof value === "string") {
          deliveryLevelsStatus[key] = derivedByKey.get(key) ?? value;
        }
      }

      return reply.send({
        learnerId: learner.id,
        gradeBand,
        baselineCompletedAt: profileRow?.baselineCompletedAt
          ? new Date(profileRow.baselineCompletedAt as unknown as string | Date).toISOString()
          : null,
        placements,
        // K1 additive fields.
        measuredBand,
        deliveryLevelsStatus,
        transitionedFromPreK,
        placementSource,
      });
    },
  );

  // ===================================================================
  // GET /api/baseline/:learnerId/adaptive-profile
  // ===================================================================
  // Latest revision of the canonical multidimensional profile — the row
  // the finalize step appends and the adaptive planner reads. A RAW revision
  // (pending rows included, guardian notes and provenance on it), so it is a
  // raw review surface (contract §7): guardian, school-scoped reviewer,
  // audited platform support — never a learner session or a care-team
  // professional (they read the care-team projection).
  app.get(
    "/api/baseline/:learnerId/adaptive-profile",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
        params: {
          type: "object",
          required: ["learnerId"],
          properties: { learnerId: { type: "string" } },
        },
      },
      preHandler: authenticate,
    },
    async (req, reply) => {
      const db = (app as any).db;
      const user = (req as any).user;
      const { learnerId } = req.params as { learnerId: string };

      reply.header("cache-control", PROFILE_READ_CACHE_CONTROL);
      const authorized = await authorizeRawProfileRead(req, reply, db, user, learnerId);
      if (!authorized) return;
      const learner = authorized.row;

      const row = await readLatestAdaptiveProfile(db, {
        learnerId: learner.id,
        tenantId: learner.tenantId,
      });
      if (!row) return reply.status(404).send({ error: "No adaptive profile yet" });
      return reply.send({ profile: rawRevisionWire(row) });
    },
  );

  // Adult / post-secondary capability state (GL-A5-4 remainder). The honest,
  // queryable answer to "can AIVO baseline an adult learner?" — derived from
  // the live bank (adult-authored items in frozen+approved versions, same
  // floors as K-12), never a hardcoded claim. Product surfaces render THIS
  // instead of implying support, and the report names exactly what a
  // qualified adult instrument must satisfy.
  app.get(
    "/api/baseline/capability/adult",
    {
      schema: {
        tags: ["Adaptive Baseline"],
        security: [{ bearerAuth: [] }],
      },
      preHandler: authenticate,
    },
    async (_req, reply) => {
      const db = (app as any).db;
      return reply.send(await adultCapabilityReport(db));
    },
  );
}
