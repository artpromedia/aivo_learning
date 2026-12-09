import { preparationStart } from "./prelearner-store.js";
import { scopePreparationPolicy } from "./prelearner-policy.js";
import { baselineCompletedPayload, enqueueBaselineCompleted } from "./baseline-completed-event.js";
/**
 * Idempotent adaptive-baseline finalization — ONE implementation with two
 * callers: the authenticated POST /api/baseline/:learnerId/finalize route
 * (routes/baseline-run.ts) and the internal reconciliation worker
 * (jobs/baseline-finalize-reconciliation.ts) that retries
 * completed-but-unfinalized sessions after transient recovery.
 *
 * Invariants this module owns (red-team AIVO P0, sections F/G/I):
 *
 *   - ATOMICITY: every downstream write runs in one transaction; a failure in
 *     any required write rolls the whole thing back, finalizedAt stays null,
 *     and the same session is safely retryable. Nothing is ever re-scored —
 *     θ is replayed deterministically from the stored responses.
 *   - HARD SUCCESS: "finalized" is returned ONLY when the learner_profiles
 *     upsert AND a learner_adaptive_profiles revision committed, the revision
 *     was read back inside the transaction as the latest row, and
 *     finalizedAt was set. An unresolvable enrolled grade ABORTS with a
 *     typed, recoverable outcome instead of committing a finalization with
 *     no canonical profile (the old adaptive_profile_skipped_unresolvable_grade
 *     silent-continue).
 *   - STAGE OBSERVABILITY: the transaction advances through named stages;
 *     a failure logs {stage, SQLSTATE, constraint, table, build sha} plus a
 *     sanitized support ref — and returns only
 *     { error: "finalize_failed", retryable: true, ref } to the client.
 *     Database details never leave the server.
 *   - NO STALE STATE (critic S2): the session row is re-read UNDER the
 *     `FOR UPDATE` lock and the placement is computed from THAT state. The
 *     caller's pre-lock row is used only to find the bank; an answer that
 *     committed between the caller's read and the lock is measured and kept,
 *     never overwritten by a spread of the older state.
 *   - TRUE DATES: `completedAt` keeps the run's own completion (a finalize
 *     only fills it when the run never completed), and the revision's
 *     `assessed_at` is that completion — not the finalize time.
 *   - FOUR-AREA SCOPE: SEL (`social`) and Speech never produce an academic
 *     placement, a mastery seed or a delivery band; every measured academic
 *     subject persists its contracts `SubjectMeasurement`
 *     (learner_profiles.subject_estimates + the revision's placements).
 *   - ONE AUTHORITATIVE RUN (migration 0394): only the learner's unfinished
 *     run (in_progress or awaiting_finalization) finalizes. An ABANDONED run
 *     is refused — a stale client (or the worker) can no longer write an old
 *     run's evidence over a newer revision.
 *   - CONSENT AT FINALIZE: effective guardian consent is rechecked under the
 *     consent gate lock before anything is derived. A withdrawal parks the
 *     run with every response preserved; nothing is written.
 *   - EXACT RECEIPT: the response names THIS session and the revision
 *     finalized from it, says whether the two really match, and reports the
 *     revision that governed before — a prior profile is never presented as
 *     this run's result. Every attempt's outcome is recorded on the session.
 */
import { createHash, randomUUID } from "node:crypto";
import {
  learnerProfiles,
  learnerAdaptiveProfiles,
  adaptiveBaselineSessions,
  baselineSkillEvidence,
  brainProfileChanges,
  brainCloneJobs,
  brainCloneJobEvents,
  learnerSkillMastery,
  enqueueAdaptiveEvent,
  parentAssessments,
} from "@aivo/db";
import { EVENTS, type BaselineLifecyclePayload } from "@aivo/events";
import { and, desc, eq, inArray, isNotNull, lt, sql } from "drizzle-orm";
import { selectRevisionForBaselineSession } from "@aivo/db";
import {
  GuardianConsentNotEffectiveError,
  assertConsentForCollection,
  parkForConsent,
  recordFinalizeOutcome,
} from "./baseline-run-state.js";
import type { BaselineRunActor } from "../lib/baseline-run-authority.js";
import {
  loadBaselineReadiness,
  persistReadinessSnapshot,
  BaselineFinalizeBlockedError,
  writeEvidenceLinks,
  BRAIN_READINESS_RECHECK_PATH,
  type LoadedBaselineReadiness,
} from "./baseline-readiness.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import { placementParentReport } from "./canonical-assessment.js";
import { applyBaselineDeliveryLevel, placementDetailsFromCoverage } from "./curriculum-alignment.js";
import { buildBaselineDecisionRecord } from "./baseline-decision-provenance.js";
import { resolveBaselineSnapshot, sessionSnapshotParams } from "./baseline-bank-provider.js";
import {
  measuredInLanguageBySubject,
  placementLanguageResult,
  type PlacementLanguageResult,
} from "./placement-language.js";
import { PRE_KT4_MEASURED_LANGUAGE, measuredInLanguageOf } from "./measured-in-language.js";
import { makeSnapshot, resolveItem as resolveSnapshotItem, type BankSnapshot } from "./baseline-bank.js";
import { hydrateSession } from "./adaptive-baseline-runner.js";
import {
  bundleBlueprintVersion,
  combinedAcademicRun,
  isDiscoveryBundle,
} from "./baseline-discovery-session.js";
import { resolveBundleCoverage } from "./discovery-coverage-service.js";
import type { DiscoveryBundleCoverage } from "@aivo/aivo-intelligence-contracts";
import {
  finalizeServerSession,
  hydrateServerSession,
  type ServingEstimator,
} from "./baseline-session.js";
import {
  PROFILE_WRITER_VERSION,
  SUPPORTED_LEVEL_POLICY_VERSION,
  composeAdaptiveProfileRow,
  writeAdaptiveProfile,
  lockLearnerRevisionWriters,
} from "./adaptive-profile-writer.js";
import {
  aggregateSelBySkill,
  buildCommunicationProfile,
  buildSelProfile,
  loadGovernedSpeechAssessment,
  loadSelAdultObservations,
} from "./speech-sel-producer.js";
import { communicationProfileSchema, selProfileSchema } from "@aivo/aivo-intelligence-contracts/schema";
import {
  DELIVERY_POLICY_V2_SHADOW_VERSION,
  DELIVERY_POLICY_VERSION,
  EVIDENCE_SUFFICIENCY_VERSION,
  GRADE_PRECISION_VERSION,
  MEASUREMENT_CLAIM_VERSION,
  canonicalSubjectKey,
  normalizeGradeBand,
  type ValidatedScaleArtifact,
} from "@aivo/scoring";
import { ESTIMATOR_VERSION, SGD_ESTIMATOR_VERSION, SUBJECT_THETA_MIN_ITEMS } from "@aivo/adaptive-baseline";
import { loadPinnedScaleArtifacts } from "./scale-artifacts.js";
import {
  SUBJECT_ESTIMATE_SEED,
  SUBJECT_ESTIMATE_SEED_SOURCE,
  authoredGradeLadderFor,
  type PersistedSubjectEstimate,
} from "./subject-measurement.js";
import {
  baselineReadinessBlockedTotal,
  baselineFinalizeOutcomeTotal,
  baselineFinalizeFailureTotal,
} from "../lib/metrics.js";

/** J4 / D2: recommendation-svc's internal placement consent route. */
export const PLACEMENT_CONSENT_PATH = "/api/recommendations/internal/placement-consent";
const PLACEMENT_CONSENT_EVENT = "baseline.placement_consent_requested";

/** Versioned identifier for the baseline placement rule, recorded in provenance. */

export const BASELINE_RULE_VERSION = "adaptive-baseline-1.0.0";

/** Typed code for the grade-unresolvable refusal (recoverable: set the grade, retry). */
export const BASELINE_GRADE_UNRESOLVABLE = "baseline_grade_unresolvable";

/**
 * The finalization transaction's named stages, in execution order. The active
 * stage is recorded on every failure log/metric so "finalize 500s" becomes
 * "the mastery_seed insert fails with 42501 on learner_skill_mastery".
 */
export const FINALIZE_STAGES = [
  "readiness_recheck",
  "readiness_snapshot",
  "learner_profile",
  "speech_sel_sections",
  "adaptive_profile",
  "curriculum_alignment",
  "profile_change",
  "mastery_seed",
  "skill_evidence",
  "clone_job",
  "session_finalize",
  "outbox",
  "audit",
] as const;
export type FinalizeStage = (typeof FINALIZE_STAGES)[number];

/** Thrown inside the transaction when the enrolled grade has no band — the
 *  canonical profile cannot exist, so finalization must NOT commit. */
export class BaselineGradeUnresolvableError extends Error {
  constructor(readonly gradeRaw: string | null) {
    super(BASELINE_GRADE_UNRESOLVABLE);
    this.name = "BaselineGradeUnresolvableError";
  }
}

/** The locked session is not this learner's unfinished run (abandoned, or a
 *  client-authoritative completion): finalizing it must not happen. */
class SessionNotFinalizableError extends Error {
  constructor(readonly status: string) {
    super("baseline_session_not_finalizable");
    this.name = "SessionNotFinalizableError";
  }
}

/** The locked session state could not be re-scored against its pinned bank. */
class LockedStateBankIntegrityError extends Error {
  constructor(readonly causeMessage: string | undefined) {
    super("baseline_locked_state_bank_integrity");
    this.name = "LockedStateBankIntegrityError";
  }
}

/**
 * Validate a composed governed Speech / SEL section against its contracts zod
 * schema before it is persisted. A section that fails (drift, or — the schema's
 * hard rule — any academic key anywhere) is a producer defect: fail closed to
 * no section (never persist a malformed one) and log paths + codes only (never
 * learner content). null in is null out (no governed section).
 */
function validateSection<T>(
  section: "speech_profile" | "sel_profile",
  value: T | null,
  schema: { safeParse(v: unknown): { success: boolean; error?: { issues: Array<{ path: Array<string | number>; code: string }> } } },
  log: any,
  sessionId: string,
): T | null {
  if (value === null) return null;
  const parsed = schema.safeParse(value);
  if (parsed.success) return value;
  log?.warn?.(
    {
      section,
      session_id: sessionId,
      issues: (parsed.error?.issues ?? []).map((i) => ({ path: i.path.join("."), code: i.code })),
    },
    "baseline_speech_sel_section_invalid",
  );
  return null;
}

/**
 * The pinned calibration artifacts by subject. Fails closed: any problem —
 * none pinned, refused, unreadable — is an empty map, i.e. band output.
 */
async function pinnedArtifactsFor(db: any, log: any): Promise<ReadonlyMap<string, ValidatedScaleArtifact>> {
  try {
    return (await loadPinnedScaleArtifacts(db)).bySubject;
  } catch (err: any) {
    log?.warn?.({ err_message: err?.message }, "baseline_scale_artifacts_unavailable");
    return new Map();
  }
}

/** Sanitized support reference (shown to the parent, echoed in server logs). */
function newSupportRef(): string {
  return `AIVO-BL-${randomUUID().replace(/-/g, "").slice(0, 10).toUpperCase()}`;
}

/** Running build's commit — same env contract as the health endpoints. */
function buildSha(): string | null {
  return process.env.GIT_SHA || process.env.AGENT_BUILD_SHA || null;
}

/** Learner reference safe for logs: a truncated sha256, never the raw id. */
function learnerLogRef(learnerId: string): string {
  return createHash("sha256").update(learnerId).digest("hex").slice(0, 16);
}

/**
 * Postgres error facts (SQLSTATE, constraint, table, column) from a driver
 * error or its cause. postgres.js, the driver behind @aivo/db, names the
 * fields `constraint_name`, `table_name` and `column_name`; node-postgres
 * names them `constraint`, `table` and `column`. Both are read: with only the
 * second set, a NOT NULL failure on staging (SQLSTATE 23502) was logged
 * without the table or the column that refused the row.
 */
export function pgErrorFacts(err: any): {
  sqlstate: string | null;
  constraint: string | null;
  table: string | null;
  column: string | null;
} {
  const text = (...values: unknown[]): string | null =>
    (values.find((value) => typeof value === "string" && value.length > 0) as string | undefined) ?? null;
  for (const e of [err, err?.cause, err?.originalError]) {
    if (e && typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) {
      return {
        sqlstate: e.code,
        constraint: text(e.constraint_name, e.constraint),
        table: text(e.table_name, e.table),
        column: text(e.column_name, e.column),
      };
    }
  }
  return { sqlstate: null, constraint: null, table: null, column: null };
}

/**
 * Minimal request-like shape emitAssessmentAudit needs. The route passes the
 * real FastifyRequest; the reconciliation worker synthesizes one (service
 * actor, no client headers).
 */
export interface AuditRequestLike {
  headers: Record<string, unknown>;
  ip?: string | null;
  log: any;
  auth?: unknown;
  user?: unknown;
}

/** A worker-side stand-in for the Fastify request the audit helper reads. */
export function serviceAuditRequest(log: any, source: string): AuditRequestLike {
  return { headers: {}, ip: null, log, user: { sub: "service", role: source } };
}

/** Per-subject placement disclosure (WS5): what the measurement may claim. */
export interface FinalizeSubjectPlacement {
  theta: number;
  independentItemCount: number;
  /** "point" (validated exact grade) or "band" (honest range). */
  calibration: "point" | "band";
  /**
   * "4" for a point, "3-5" for a band — never a band formatted as a grade.
   * Null only when nothing was measured (never an enrollment-centred band);
   * every entry here carries a θ, so it is set.
   */
  bandLabel: string | null;
  exactGradeEquivalent: string | null;
  precisionReason: string;
  precisionMethod: string;
  cutScoreVersion: string | null;
  /** K-T4: the language this subject's items were served (and measured) in. */
  measuredInLanguage: string;
}

/** The placement payload answered on success AND on idempotent replay. */
export interface FinalizePlacementResponse {
  learnerId: string;
  thetaPlacement: number | null;
  subjectThetas: Record<string, number> | null;
  /** WS5 — per-subject calibration flags beside the raw thetas. Null on
   *  legacy replays where the enrolled band cannot be resolved. */
  subjectPlacements?: Record<string, FinalizeSubjectPlacement> | null;
  itemsAdministered: number | null;
  profile?: unknown;
  dynamicAssessment?: { retestedItems: number; bySubject: unknown };
  adaptiveProfileId: string | null;
  adaptiveProfileVersion: number | null;
  finalizedAt: string | null;
  alreadyFinalized: boolean;
  /** The session this receipt is for (the one named in the request). */
  sessionId: string;
  /**
   * True when `adaptiveProfileId` is the revision finalized from THIS session
   * (`source_baseline_session_id`). For an unlinked pre-0296 session the
   * legacy revision pointer is informational only. It cannot supply any
   * measurements and must not be shown as the result of this session.
   */
  revisionMatchesSession: boolean;
  /**
   * The revision that governed this learner BEFORE this run's revision was
   * written (the newest approved revision below it), or null when there was
   * none. A rebaseline's prior profile, kept apart from the new run's result.
   */
  priorGoverningRevision: { id: string; profileVersion: number } | null;
  /**
   * K-T4: the learner's instruction language at start and the language each
   * subject was measured in (English, with the reason, when the subject's
   * items are not reviewed in that language).
   */
  placementLanguage: PlacementLanguageResult;
}

export type FinalizeOutcome =
  | { kind: "finalized"; response: FinalizePlacementResponse }
  | { kind: "already_finalized"; response: FinalizePlacementResponse }
  | { kind: "blocked"; readiness: LoadedBaselineReadiness["readiness"] }
  /** Guardian consent is not effective: parked, nothing derived, responses kept. */
  | { kind: "consent_required" }
  /** Not the learner's unfinished run (abandoned / client-authoritative completion). */
  | { kind: "not_finalizable"; status: string }
  | { kind: "bank_integrity"; ref: string }
  | { kind: "grade_unresolvable"; ref: string }
  | { kind: "failed"; stage: FinalizeStage; ref: string };

export interface FinalizeSessionInput {
  db: any;
  /** The learners row (id/tenantId/gradeLevel — loaded + authorized by the caller). */
  learner: any;
  /** The adaptive_baseline_sessions row to finalize. */
  row: any;
  estimator: ServingEstimator;
  exitTicket?: { feeling?: string; workedBest?: string[]; breaksTaken?: number };
  request: AuditRequestLike;
  log: any;
  /** Correlation id recorded on failure logs (Fastify req.id or a worker run id). */
  requestId?: string;
  /**
   * The capability the caller finalizes under (the route passes the resolved
   * run authority). Absent for the reconciliation worker, which acts as the
   * service on a run whose responses are already complete.
   */
  actor?: BaselineRunActor;
}

/** Latest revision within the same learner and tenant, including legacy pointers. */
async function latestProfileRevision(db: any, learner: { id: string; tenantId: string | null }) {
  if (!learner.tenantId) return null;
  const [rev] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      profileVersion: learnerAdaptiveProfiles.profileVersion,
    })
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, learner.id),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  return rev ?? null;
}

/**
 * The newest approved revision BELOW `belowVersion` — what governed before
 * the revision at that version was written. Null when there was none.
 */
async function governingRevisionBefore(db: any, learner: any, belowVersion: number | null) {
  if (!learner.tenantId || belowVersion == null) return null;
  const [prior] = await db
    .select({ id: learnerAdaptiveProfiles.id, profileVersion: learnerAdaptiveProfiles.profileVersion })
    .from(learnerAdaptiveProfiles)
    .where(
      and(
        eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
        eq(learnerAdaptiveProfiles.learnerId, learner.id),
        eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
        lt(learnerAdaptiveProfiles.profileVersion, belowVersion),
      ),
    )
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  return prior ?? null;
}

/**
 * A receipt is written under the session lock with the source revision. The
 * learner_profiles row is a moving projection, never a source for replay.
 */
async function readFinalizedReplay(
  db: any,
  learner: any,
  sessionId: string,
): Promise<FinalizePlacementResponse> {
  const own = learner.tenantId
    ? await selectRevisionForBaselineSession(db, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        sessionId,
      })
    : null;
  const [sess] = await db
    .select({ finalizedAt: adaptiveBaselineSessions.finalizedAt, state: adaptiveBaselineSessions.state })
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.id, sessionId),
        eq(adaptiveBaselineSessions.learnerId, learner.id),
        eq(adaptiveBaselineSessions.tenantId, learner.tenantId),
      ),
    )
    .limit(1);
  const finalizedAt = sess?.finalizedAt instanceof Date ? sess.finalizedAt.toISOString() : sess?.finalizedAt ?? null;
  const state = sess?.state;
  const stored = state?.finalizationReceipt;
  const saved: FinalizePlacementResponse | undefined = stored?.version === 1 ? stored.response : undefined;
  // Preserve P03-W3 for a scoped historical session. A receipt without its
  // linked revision is inconsistent, not a reason to borrow another run.
  const pointer = own ?? (learner.tenantId && finalizedAt && stored == null
    ? await latestProfileRevision(db, learner) : null);
  const identity = {
    learnerId: learner.id,
    sessionId,
    finalizedAt,
    alreadyFinalized: true,
    adaptiveProfileId: pointer?.id ?? null,
    adaptiveProfileVersion: pointer?.profileVersion ?? null,
    revisionMatchesSession: own != null,
  };
  if (
    own && saved && finalizedAt && saved.finalizedAt === finalizedAt &&
    saved.learnerId === learner.id && saved.sessionId === sessionId &&
    saved.adaptiveProfileId === own.id && saved.adaptiveProfileVersion === own.profileVersion
  ) {
    // Project only fields of the public receipt. Neither the rest of the
    // session nor the revision's internal measurement records leave here.
    return {
      ...identity,
      thetaPlacement: saved.thetaPlacement,
      subjectThetas: saved.subjectThetas,
      subjectPlacements: saved.subjectPlacements,
      itemsAdministered: saved.itemsAdministered,
      profile: saved.profile,
      dynamicAssessment: saved.dynamicAssessment,
      priorGoverningRevision: saved.priorGoverningRevision,
      placementLanguage: saved.placementLanguage,
    };
  }

  // Older linked runs have no receipt. Read only evidence this run actually
  // measured. A carried-forward placement or a shadow estimator that did
  // not serve the run would be a different measurement. Raw counts and
  // other unavailable fields stay unknown. Never re-score stored answers.
  const shadow = own ? state?.estimatorShadow : undefined;
  const mode = shadow?.servingEstimator;
  const theta = mode === "sgd" || mode === "posterior" ? shadow[mode]?.theta : null;
  const recorded: Record<string, string> = {};
  const subjectThetas: Record<string, number> = {};
  for (const [key, value] of Object.entries(own?.academicPlacements ?? {})) {
    const placement = value as { source?: string; measurement?: { theta?: number; basis?: string } } | null;
    const m = placement?.measurement;
    if (placement?.source !== "baseline" || m?.basis !== "estimated" || typeof m.theta !== "number" || !Number.isFinite(m.theta)) continue;
    recorded[key] = measuredInLanguageOf(m, true) ?? PRE_KT4_MEASURED_LANGUAGE;
    subjectThetas[key] = Math.round(m.theta * 10) / 10;
  }
  return {
    ...identity,
    thetaPlacement: Number.isFinite(theta) ? theta : null,
    subjectThetas: Object.keys(subjectThetas).length ? subjectThetas : null,
    itemsAdministered: null,
    priorGoverningRevision: own ? await governingRevisionBefore(db, learner, own.profileVersion) : null,
    placementLanguage: placementLanguageResult(state?.bankParams?.placementLanguage, recorded),
  };
}

/**
 * Finalize a baseline session. Deterministic and idempotent: replays the
 * persisted placement for an already-finalized session, serializes concurrent
 * finalizes on the session row lock, and NEVER re-scores answers — the θ
 * placement is recomputed from the same stored responses on every attempt.
 */
export async function finalizeBaselineSession(input: FinalizeSessionInput): Promise<FinalizeOutcome> {
  const { db, learner, row, estimator, exitTicket, request, log } = input;

  // Idempotent replay: an already-FINALIZED session (finalizedAt set) returns
  // its persisted placement instead of re-running (and duplicating
  // append-only rows). status="completed" alone is NOT sufficient — the last
  // /respond sets that before any downstream write has happened.
  if (row.finalizedAt != null) {
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "already_finalized" });
    return { kind: "already_finalized", response: await readFinalizedReplay(db, learner, row.id) };
  }

  // The caller's row locates the bank only. The placement is computed from
  // the state re-read under the row lock below (S2) — never from this read.
  const persisted = row.state as any;
  let snapshot!: BankSnapshot;
  try {
    snapshot = persisted.generatedBank
      ? makeSnapshot(persisted.generatedBank)
      : // The frozen bank version the session PINNED, never the default by now.
        await resolveBaselineSnapshot(db, sessionSnapshotParams(learner.id, persisted));
  } catch (err: any) {
    const ref = newSupportRef();
    log?.error?.({ err_message: err?.message, session_id: row.id, ref }, "baseline_finalize_failed");
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "bank_integrity" });
    await recordFinalizeOutcome(db, row.id, "bank_integrity", ref);
    return { kind: "bank_integrity", ref };
  }
  const artifacts = await pinnedArtifactsFor(db, log);
  const enrolledBand = normalizeGradeBand(learner.gradeLevel ?? null);

  // ATOMIC FINALIZATION. Every required downstream write — learner profile,
  // canonical adaptive profile, curriculum delivery level, decision
  // provenance, per-subject mastery placement, clone job, session status,
  // outbox event, and the audit event — runs inside ONE transaction. If ANY
  // of them fails the transaction rolls back, so the session is NEVER marked
  // finalized on a partial write. The caller can safely retry; a concurrent
  // finalize serializes on the FOR UPDATE row lock and then replays
  // idempotently.
  let stage: FinalizeStage = "readiness_recheck";
  let committed: FinalizePlacementResponse | null = null;
  try {
    committed = await db.transaction(async (tx: any) => {
      // CONSENT FIRST (lock order: consent gate → session row → revision
      // writers). Finalizing derives a profile from the child's responses, so
      // effective guardian consent is required here exactly as on an answer:
      // read under the gate lock, a withdrawal either committed before (the
      // finalize is refused, the run parks, every response is preserved) or
      // commits after this transaction.
      await assertConsentForCollection(tx, learner);
      // Lock the session row so concurrent finalizes serialize — and re-read
      // EVERYTHING the finalize consumes under that lock (S2): an answer that
      // committed after the caller's read is part of the evidence, and the
      // state written back below is this one, never the caller's copy.
      const [locked] = await tx
        .select({
          finalizedAt: adaptiveBaselineSessions.finalizedAt,
          status: adaptiveBaselineSessions.status,
          state: adaptiveBaselineSessions.state,
          startedAt: adaptiveBaselineSessions.startedAt,
          completedAt: adaptiveBaselineSessions.completedAt,
        })
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, row.id))
        .for("update")
        .limit(1);
      if (!locked || locked.finalizedAt != null) {
        // A peer already finalized while we waited on the lock — replay.
        return null;
      }
      // ONE AUTHORITATIVE RUN. Only the learner's unfinished run finalizes:
      // in_progress (a finalize that closes the run early), awaiting
      // finalization, or a server-scored run an image built before 0394 left
      // 'completed' during a rollout. An abandoned run was superseded — its
      // answers are older than the run that replaced it — and a 'completed'
      // row with no pinned bank is the retired client-authoritative route's,
      // which wrote its own profile and was never a candidate.
      const lockedStateProbe = (locked.state ?? {}) as Record<string, unknown>;
      const finalizable =
        locked.status === "in_progress" ||
        locked.status === "awaiting_finalization" ||
        (locked.status === "completed" && "bankRef" in lockedStateProbe);
      if (!finalizable) throw new SessionNotFinalizableError(String(locked.status));
      // The revision writers' per-learner lock, BEFORE the first
      // learner-scoped row lock below (the learner_profiles upsert, the
      // learners curriculum update): recommendation-svc's apply takes this
      // lock first and then updates those rows, so taking it any later
      // (writeAdaptiveProfile re-takes it, re-entrantly) closes a deadlock
      // cycle with a concurrent apply.
      await lockLearnerRevisionWriters(tx, learner.id);
      const finalizeClock = new Date();
      const lockedState = locked.state as any;
      let session = hydrateServerSession(lockedState);
      // Four-area Discovery bundle: the legacy global outputs are finalized from
      // ONE combined BaselineState built from the ACADEMIC sections' records in
      // bundle order (contract §1.2, maps/P01.md step 5). SEL / Speech never
      // enter it, so the combined placement can carry no `social` / `speech`
      // academic score. The top-level run on the locked state is only the
      // current section's run.
      const discoveryBundle = isDiscoveryBundle(lockedState) ? lockedState.discovery : null;
      if (discoveryBundle) {
        session = { ...session, run: hydrateSession(combinedAcademicRun(discoveryBundle, snapshot)) };
      }
      let final: ReturnType<typeof finalizeServerSession>;
      try {
        final = finalizeServerSession({
          session,
          snapshot,
          estimator,
          measurement: { enrolledBand, artifacts, now: finalizeClock },
        });
      } catch (err: any) {
        throw new LockedStateBankIntegrityError(err?.message);
      }
      // The bundle's four-area coverage, evaluated from the LOCKED state under
      // the FOR UPDATE lock (S2). Unfinished sections close as `finalized_early`
      // and coverage shows the truth (contract §6). Governed external Speech
      // evidence is read here; adult SEL observations have no landed governed
      // source yet (§9 Q5), so none are passed.
      let discoveryCoverage: DiscoveryBundleCoverage | null = null;
      if (discoveryBundle) {
        try {
          discoveryCoverage = await resolveBundleCoverage(tx, {
            learnerId: learner.id,
            bundleId: row.id,
            snapshot,
            discovery: discoveryBundle,
            gradeBand: lockedState.bankParams?.gradeBand ?? learner.gradeLevel ?? null,
            finalized: true,
            evaluatedAt: finalizeClock.toISOString(),
            estimator: final.subjectEstimatorMode,
          });
        } catch (err: any) {
          // Coverage is additive disclosure — a computation problem must never
          // fail an otherwise-committed finalize. Fail closed to no coverage
          // (the family view then falls back to the contracts legacy rule).
          log?.warn?.({ err_message: err?.message, session_id: row.id }, "baseline_discovery_coverage_failed");
          discoveryCoverage = null;
        }
      }
      const {
        result,
        subjectThetas,
        subjectMeasurements,
        retestSummaries,
        subjectItemCounts,
        estimatorShadow,
        servingEstimator,
        servingEstimatorVersion,
        servingFallbackReason,
      } = final;
      if (servingFallbackReason) {
        // Posterior serving was requested but unusable (prior-only or
        // bound-pinned) — the finalize FELL BACK to SGD. Fail-closed, loud.
        log?.warn?.(
          { reason: servingFallbackReason, session_id: row.id },
          "baseline_estimator_posterior_fallback",
        );
      }
      const hasSubjectThetas = Object.keys(subjectThetas).length > 0;
      // The run's own completion (never overwritten); a finalize of a run
      // that never completed completes it now. That instant is when the
      // evidence was assessed.
      const completedAt: Date = locked.completedAt ?? finalizeClock;
      const measured = subjectMeasurements ?? {};
      const subjectEstimateRecords: Record<string, PersistedSubjectEstimate> = {};
      // Academic θ per canonical subject for the delivery bands — exactly
      // the θ each placement's operational band came from.
      const academicThetas: Record<string, number> = {};
      for (const [key, m] of Object.entries(measured)) {
        subjectEstimateRecords[key] = m.record;
        if (m.record.basis === "estimated" && m.record.theta !== null) academicThetas[key] = m.record.theta;
      }
      const hasSubjectEstimates = Object.keys(subjectEstimateRecords).length > 0;
      const subjectEstimatorVersion =
        final.subjectEstimatorMode === "posterior" ? ESTIMATOR_VERSION : SGD_ESTIMATOR_VERSION;
      const measurementLineage: Record<string, unknown> = {
        writerVersion: PROFILE_WRITER_VERSION,
        kernelVersion: final.kernelVersion,
        estimatorMode: final.subjectEstimatorMode,
        estimatorVersion: subjectEstimatorVersion,
        servingEstimator,
        servingEstimatorVersion,
        ...(servingFallbackReason ? { servingFallbackReason } : {}),
        sufficiencyVersion: EVIDENCE_SUFFICIENCY_VERSION,
        claimVersion: MEASUREMENT_CLAIM_VERSION,
        gradePrecisionVersion: GRADE_PRECISION_VERSION,
        deliveryPolicyVersion: DELIVERY_POLICY_VERSION,
        deliveryPolicyShadowVersion: authoredGradeLadderFor(snapshot.bankId, snapshot.bankVersion)
          ? DELIVERY_POLICY_V2_SHADOW_VERSION
          : null,
        supportedLevelPolicy: SUPPORTED_LEVEL_POLICY_VERSION,
        bankId: snapshot.bankId,
        bankVersion: snapshot.bankVersion,
        bankContentHash: snapshot.bankContentHash ?? null,
        itemPoolSnapshotHash: snapshot.itemPoolSnapshotHash,
        // Per-subject estimates start at 0 (contract §5.2); the serving run's
        // own seed (prior profile / enrolled-grade ladder) is not persisted on
        // the session, so it is recorded as unrecorded — never guessed.
        seed: SUBJECT_ESTIMATE_SEED,
        seedSource: SUBJECT_ESTIMATE_SEED_SOURCE,
        servingRunSeedSource: "legacy_unrecorded",
        scaleArtifacts: Object.values(measured)
          .filter((m) => m.artifact !== null)
          .map((m) => ({
            subjectKey: m.record.subjectKey,
            artifactId: m.artifact!.artifactId,
            key: m.artifact!.key,
            version: m.artifact!.version,
            digest: m.artifact!.digest,
            scope: m.artifact!.scope,
          })),
      };

      // 0) CARE-TEAM FINALIZE GATE (ADR 0014 Decision 3). Re-evaluate the
      // PINNED requirement set (the policy this run started under — legacy
      // null-pin sessions fall back to the ACTIVE set). Finalize is ALWAYS
      // strict: a mid-run revocation or policy edit that broke a required
      // input aborts the WHOLE transaction via a typed error — no placement,
      // no clone job, no session completion — and the caller parks the run
      // as a resumable pending_resolution 409 with every learner response
      // preserved.
      stage = "readiness_recheck";
      let finalizeCtx = await loadBaselineReadiness(tx, {
        learnerId: learner.id,
        requirementSetId: (row as any).requirementSetId ?? undefined,
      });
      if(lockedState.preparation){
        const frozen=await preparationStart(tx,learner,lockedState.preparation);
        finalizeCtx=scopePreparationPolicy(finalizeCtx,frozen.receipts,frozen.scope.source,true);
      }
      if (!finalizeCtx.readiness.canFinalize) {
        throw new BaselineFinalizeBlockedError(finalizeCtx);
      }

      // 0b) Snapshot the ALLOW decision + write the attribution ledger rows
      // for every satisfied requirement, atomically WITH finalization.
      stage = "readiness_snapshot";
      const finalSnap = await persistReadinessSnapshot(tx, {
        learner,
        readiness: finalizeCtx.readiness,
        trigger: "baseline_finalize",
        sessionId: row.id,
      });
      await writeEvidenceLinks(tx, finalizeCtx.satisfiedEvidence, new Date());

      // 1) Multidimensional learner profile (idempotent upsert by learner).
      stage = "learner_profile";
      await tx
        .insert(learnerProfiles)
        .values({
          tenantId: learner.tenantId,
          learnerId: learner.id,
          thetaPlacement: result.finalTheta,
          subjectThetas: hasSubjectThetas ? subjectThetas : null,
          modalityFit: result.profile.modalityFit,
          processingSpeedMs: result.profile.processingSpeedMs,
          frustrationRate: result.profile.frustrationRate,
          attentionRunLength: result.profile.attentionRunLength,
          frustrationTolerance: result.profile.frustrationTolerance,
          itemsAdministered: result.itemsAdministered,
          subjectEstimates: hasSubjectEstimates ? subjectEstimateRecords : null,
          baselineCompletedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: learnerProfiles.learnerId,
          set: {
            thetaPlacement: result.finalTheta,
            subjectThetas: hasSubjectThetas ? subjectThetas : null,
            subjectEstimates: hasSubjectEstimates ? subjectEstimateRecords : null,
            modalityFit: result.profile.modalityFit,
            processingSpeedMs: result.profile.processingSpeedMs,
            frustrationRate: result.profile.frustrationRate,
            attentionRunLength: result.profile.attentionRunLength,
            frustrationTolerance: result.profile.frustrationTolerance,
            itemsAdministered: result.itemsAdministered,
            baselineCompletedAt: new Date(),
            rebaselineRequestedAt: null,
            updatedAt: new Date(),
          },
        });

      // Governed Speech / SEL sections (migration 0300), composed by the
      // Speech/SEL producer from governed evidence read under the finalize lock:
      //   - Speech: the learner's latest completed governed speech assessment;
      //   - SEL: structured adult observations (therapist behavioral) + the
      //     Discovery SEL section's UNSCORED per-skill counts (never a score).
      // null when no governed evidence exists — never a fabricated section, and
      // never the 1.0 adult-reported synthesis (contract §2.3, §9 Q5/Q6/Q16).
      stage = "speech_sel_sections";
      const speechProfile = buildCommunicationProfile({
        speech: await loadGovernedSpeechAssessment(tx, learner.id),
      });
      const selAdultObservations = await loadSelAdultObservations(tx, learner.id);
      const selSection = discoveryBundle?.sections?.sel;
      const selTasksResponded = selSection?.itemsAnswered ?? 0;
      const selTaskEvidence =
        selTasksResponded > 0
          ? { tasksResponded: selTasksResponded, bySkill: aggregateSelBySkill(selSection?.selBySkill ?? {}) }
          : null;
      const selProfile = buildSelProfile({
        adultObservations: selAdultObservations,
        learnerTaskEvidence: selTaskEvidence,
        taskObservedAt: selTaskEvidence ? completedAt.toISOString() : null,
      });
      // Validate the composed sections against the contracts zod schemas before
      // they are persisted (the .strict() schemas reject any academic key and
      // any drift). A section that fails to validate is a producer defect — fail
      // closed to no section (never write a malformed one), loud in the log.
      const validatedSpeechProfile = validateSection(
        "speech_profile",
        speechProfile,
        communicationProfileSchema,
        log,
        row.id,
      );
      const validatedSelProfile = validateSection("sel_profile", selProfile, selProfileSchema, log, row.id);

      // 2) Canonical append-only adaptive-profile revision. An unresolvable
      // enrolled grade is a TYPED, RECOVERABLE refusal that aborts the whole
      // transaction — never a warn-and-continue: a 200 finalize without a
      // canonical profile revision is exactly the integrity gap this guards.
      stage = "adaptive_profile";
      const composed = composeAdaptiveProfileRow({
        learnerId: learner.id,
        tenantId: learner.tenantId,
        enrolledGradeRaw: learner.gradeLevel ?? null,
        result,
        subjectMeasurements: measured,
        retestSummaries,
        readingDifficulty: session.run.state.readingDifficulty,
        // Carried from the pre-run access check through the session state,
        // so the finalized profile records what the learner actually chose
        // instead of a hardcoded neutral default.
        accessPreferences: lockedState.accessPreferences,
        // Adult/official access evidence loaded at start (with row-level
        // provenance) — the legitimate source for requiresAAC etc.
        accessContext: lockedState.accessContext,
        now: finalizeClock.toISOString(),
        // Measurement-method provenance (WS5) — persisted as first-class
        // columns on the revision so the family view can disclose how the
        // placements were measured and against which calibrated bank.
        assessmentMethod: `adaptive-baseline-3pl/${final.kernelVersion}/${servingEstimatorVersion}`,
        calibrationVersion: `${snapshot.bankId}@${snapshot.bankVersion}`,
        // Measurement provenance (migration 0296): when and from which run
        // the evidence was collected, and by which estimator.
        assessedAt: completedAt.toISOString(),
        assessmentStartedAt: locked.startedAt ? new Date(locked.startedAt).toISOString() : null,
        sourceBaselineSessionId: row.id,
        estimatorVersion: subjectEstimatorVersion,
        measurementLineage,
        // Four-area coverage persisted on the revision (migration 0296 column);
        // null for a non-Discovery finalize (the family view then infers legacy).
        discoveryCoverage,
        // Governed Speech / SEL sections (migration 0300 columns); null when no
        // governed evidence exists.
        speechProfile: validatedSpeechProfile,
        selProfile: validatedSelProfile,
      });
      if (!composed) {
        throw new BaselineGradeUnresolvableError(learner.gradeLevel ?? null);
      }
      // What governs BEFORE this run's revision exists — reported on the
      // receipt as the prior profile, never as this run's result.
      const [priorGoverning] = learner.tenantId
        ? await tx
            .select({ id: learnerAdaptiveProfiles.id, profileVersion: learnerAdaptiveProfiles.profileVersion })
            .from(learnerAdaptiveProfiles)
            .where(
              and(
                eq(learnerAdaptiveProfiles.tenantId, learner.tenantId),
                eq(learnerAdaptiveProfiles.learnerId, learner.id),
                eq(learnerAdaptiveProfiles.reviewStatus, "approved"),
              ),
            )
            .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
            .limit(1)
        : [];
      const written = await writeAdaptiveProfile(tx, composed);
      // Read-after-write invariant: the revision just appended must come back
      // as the learner's latest — inside the same transaction, so a silent
      // write anomaly (RLS filtering the row away, a trigger rewriting it)
      // aborts finalization instead of committing an unreadable profile.
      const readBack = await latestProfileRevision(tx, learner);
      if (
        !readBack ||
        readBack.id !== written.id ||
        readBack.profileVersion !== written.profileVersion ||
        !(Number.isInteger(written.profileVersion) && written.profileVersion > 0)
      ) {
        throw new Error(
          `adaptive profile read-after-write mismatch (wrote v${written.profileVersion}, read ${readBack?.profileVersion ?? "none"})`,
        );
      }
      const version = written.profileVersion;

      // 3) Curriculum delivery level + 4) decision provenance.
      stage = "curriculum_alignment";
      // Academic subjects only (SEL / Speech never get a delivery band), from
      // the same θ the placements' operational bands were projected from.
      // The GRADE BAND can differ: the bands are projected against the
      // alignment's stored grade_band (it wins when set), the placements
      // against learners.grade_level. identity-svc writes both together on a
      // grade change, so they agree unless an alignment's grade_band was
      // left stale by some other writer.
      const applied = await applyBaselineDeliveryLevel(tx, log, {
        learnerId: learner.id,
        theta: result.finalTheta,
        subjectThetas: Object.keys(academicThetas).length > 0 ? academicThetas : null,
        // The global θ is the SERVING estimator's (which can fall back from
        // posterior to SGD); the per-subject θs are the configured mode's.
        estimator: servingEstimatorVersion,
        subjectEstimator: subjectEstimatorVersion,
        // BX02 item 7 + D-05: a ladder bank records BOTH policies' bands, and
        // baseline finalization holds delivery-policy/2 in shadow until a
        // parent approves the D2 placement-consent recommendation enqueued below.
        ladder: authoredGradeLadderFor(snapshot.bankId, snapshot.bankVersion),
        holdPolicyV2ForConsent: true,
        // BX02 item 1/4 & C5: every academic tutor subject gets a band + honest
        // status (`sufficient` / `provisional` / `insufficient_items` with
        // reason / `not_measured` / `deferred`); SEL/Speech get `observation` /
        // `deferred` / `not_measured`. The counts come from the SERVING
        // snapshot — what this learner could actually have been asked.
        placement: {
          bankSubjectItemCounts: (() => {
            const counts: Record<string, number> = {};
            for (const it of snapshot.items) {
              const key = canonicalSubjectKey(it.baseline.subjectId ?? null);
              if (key) counts[key] = (counts[key] ?? 0) + 1;
            }
            return counts;
          })(),
          placementFloor: SUBJECT_THETA_MIN_ITEMS,
          observationSubjects: [
            ...(validatedSelProfile ? ["social"] : []),
            ...(validatedSpeechProfile ? ["speech"] : []),
          ],
          subjectSufficiency: Object.fromEntries(
            Object.entries(measured).map(([key, m]) => [
              key,
              {
                level: m.record.sufficiency.level,
                reasons: m.record.sufficiency.reasons,
                independentCount: m.record.independentCount,
              },
            ]),
          ),
          subjectDetails: placementDetailsFromCoverage(discoveryCoverage),
        },
      });
      if (!applied.ok && applied.reason === "write_failed") {
        // WS1.7: A failed curriculum_alignment write must NEVER be swallowed as
        // non-fatal during baseline finalize — abort the transaction so the
        // caller retries durably rather than committing a baseline with no
        // persisted placement.
        throw new Error(
          `curriculum_alignment_write_failed: baseline placement could not be persisted for learner ${learner.id}`,
        );
      }
      const patch =
        (applied as {
          patch?: { deliveryLevel?: string; gradeBand?: string; deliveryLevels?: Record<string, string> };
        } | null)?.patch ?? null;

      // J4 / D2: the served bands are not final. Both projections are on the
      // alignment (served + shadow); the delivery-policy/2 placement goes to
      // the D3 approvers as a recommendation, applied only on approval.
      const consentLadder = authoredGradeLadderFor(snapshot.bankId, snapshot.bankVersion);
      if (consentLadder && learner.tenantId && Object.keys(academicThetas).length > 0) {
        // J4: the latest completed parent report travels with the request so
        // the approver sees where it disagrees with the baseline.
        const [parentRow] = await tx
          .select({
            id: parentAssessments.id,
            submitterRelationship: parentAssessments.submitterRelationship,
            communicationMode: parentAssessments.communicationMode,
            deviceInteraction: parentAssessments.deviceInteraction,
            responseMethod: parentAssessments.responseMethod,
            attentionSpan: parentAssessments.attentionSpan,
            diagnoses: parentAssessments.diagnoses,
            responses: parentAssessments.responses,
          })
          .from(parentAssessments)
          .where(and(eq(parentAssessments.learnerId, learner.id), isNotNull(parentAssessments.completedAt)))
          .orderBy(desc(parentAssessments.completedAt))
          .limit(1);
        const parentReport = parentRow ? placementParentReport(parentRow) : null;
        await enqueueAdaptiveEvent(tx, {
          tenantId: learner.tenantId,
          learnerId: learner.id,
          eventType: PLACEMENT_CONSENT_EVENT,
          aggregateType: "adaptive_baseline_session",
          aggregateId: row.id,
          payload: {
            learnerId: learner.id,
            sessionId: row.id,
            enrolledGrade: patch?.gradeBand ?? enrolledBand ?? learner.gradeLevel ?? null,
            subjectThetas: academicThetas,
            currentDeliveryLevels: patch?.deliveryLevels ?? {},
            currentGlobalDeliveryLevel: patch?.deliveryLevel ?? null,
            ladder: consentLadder as unknown as Record<string, unknown>,
            ...(parentReport ? { parentReport } : {}),
          },
          sourceService: "assessment-svc",
          audience: "recommendation-svc",
          targetPath: PLACEMENT_CONSENT_PATH,
          idempotencyKey: `placement_consent:${row.id}`,
        });
      }

      stage = "profile_change";
      const decision = buildBaselineDecisionRecord({
        learnerId: learner.id,
        tenantId: learner.tenantId ?? null,
        theta: result.finalTheta,
        subjectThetas: hasSubjectThetas ? subjectThetas : null,
        itemsAdministered: result.itemsAdministered,
        frustrationRate: result.profile.frustrationRate,
        modalityFit: result.profile.modalityFit,
        deliveryLevel: patch?.deliveryLevel ?? null,
        gradeBand: patch?.gradeBand ?? null,
        ruleVersion: BASELINE_RULE_VERSION,
        effectiveAt: new Date().toISOString(),
      });
      await tx.insert(brainProfileChanges).values({
        id: `baseline-${row.id}`,
        tenantId: learner.tenantId ?? "",
        learnerId: learner.id,
        brainProfileId: "baseline-pending",
        revision: 1,
        kind: decision.kind,
        fields: decision.fields,
        summary: decision.summary,
        source: decision.source,
        requiresAck: decision.requiresAck,
        createdAt: decision.effectiveAt,
      });

      // 5) Per-subject mastery placement — seed learner_skill_mastery from
      // the baseline θ so mastery-svc's model starts from a real placement
      // (previously the baseline never wrote mastery).
      //
      // Keys: the skill id keeps the RAW subject (`baseline:${raw}`) for
      // upsert continuity with every earlier seed; the evidence volume is
      // looked up by the CANONICAL key subjectItemCounts is keyed by (critic
      // §B16 — a raw lookup gave `social_studies` nObs 0). SEL / Speech never
      // appear here (the compat θ map carries academic subjects only).
      stage = "mastery_seed";
      if (learner.tenantId) {
        for (const [subject, theta] of Object.entries(subjectThetas)) {
          const t = Number(theta);
          const pMastery = 1 / (1 + Math.exp(-t));
          const skillId = `baseline:${subject}`;
          const nObs = subjectItemCounts?.[canonicalSubjectKey(subject) ?? subject] ?? 0;
          await tx
            .insert(learnerSkillMastery)
            .values({
              learnerId: learner.id,
              tenantId: learner.tenantId,
              skillId,
              subject,
              pMastery,
              theta: t,
              pInit: pMastery,
              nObs,
              modelVersion: "baseline-v2",
              updatedAt: new Date(),
            })
            .onConflictDoUpdate({
              target: [learnerSkillMastery.learnerId, learnerSkillMastery.skillId],
              set: {
                tenantId: learner.tenantId,
                subject,
                pMastery,
                theta: t,
                pInit: pMastery,
                nObs,
                modelVersion: "baseline-v2",
                updatedAt: new Date(),
              },
            });
        }
      }

      // 5b) PER-GRAPH-SKILL BASELINE EVIDENCE (BD-3 item 3). One row per
      // ANSWERED item whose bank blueprint carries a graph_skill_id: the
      // outcome (correct | incorrect | skipped — a skip is recorded honestly,
      // never as wrong) plus the item's difficulty. EVIDENCE, not mastery:
      // the baseline:<subject> anchors above are untouched (mastery-svc and
      // recommendation-svc depend on them); learning-svc's lesson planner
      // reads these rows so the first lessons target real missed skills.
      // Idempotent per (session, item) — finalize replays insert nothing.
      stage = "skill_evidence";
      if (learner.tenantId) {
        const administered = session.run?.state?.administered ?? [];
        for (const response of administered) {
          const bankItem = resolveSnapshotItem(snapshot, response.itemId);
          if (!bankItem?.graphSkillId) continue;
          // SEL tasks are never scored evidence (contract §1.2); the combined
          // academic run excludes them on discovery bundles, and the explicit
          // role check keeps any legacy-path SEL MCQ out too.
          if (bankItem.role === "sel_task") continue;
          await tx
            .insert(baselineSkillEvidence)
            .values({
              tenantId: learner.tenantId,
              learnerId: learner.id,
              sessionId: row.id,
              subject: bankItem.baseline.subjectId ?? "general",
              graphSkillId: bankItem.graphSkillId,
              subDomain: bankItem.subDomain ?? null,
              itemKey: response.itemId,
              outcome: response.skipped ? "skipped" : response.correct ? "correct" : "incorrect",
              difficulty: bankItem.baseline.difficulty,
              standardCode: bankItem.standardCode ?? null,
              bankVersion: snapshot.bankVersion,
              source: "baseline_v2",
              answeredAt: completedAt,
            })
            .onConflictDoNothing();
        }
      }

      // 6) DURABLE BRAIN CLONE JOB — the transactional outbox (AIVO-P1-09).
      // A row in brain_clone_jobs commits ATOMICALLY with the baseline result
      // and profile revision above: if this insert fails the whole finalize
      // rolls back, and if finalize commits the job is durably queued — no
      // fire-and-forget HTTP call, no event that can be lost between commit
      // and publish. brain-svc's clone-job worker claims it, re-checks
      // consent, and builds the clone (services/brain-svc clone_job_worker.py).
      //
      // Idempotency: one non-terminal job per (tenant, learner). A
      // crash-and-retry finalize re-enters this transaction (finalizedAt
      // still null) and finds its own previous job row only if the prior
      // attempt committed — in which case finalizedAt would be set and the
      // replay path above answers. A learner re-baselining after a completed
      // job gets a NEW job for the new revision.
      stage = "clone_job";
      if (learner.tenantId) {
        // Status vocabulary is the canonical CLONE_STATUSES set
        // (docs/brain-clone-state-machine.md): a retry is "queued" again
        // (backoff rides on retry_count + updated_at), a consent-blocked
        // job is "awaiting_required_inputs".
        const [openJob] = await tx
          .select({ id: brainCloneJobs.id })
          .from(brainCloneJobs)
          .where(
            and(
              eq(brainCloneJobs.tenantId, learner.tenantId),
              eq(brainCloneJobs.learnerId, learner.id),
              inArray(brainCloneJobs.status, [
                "queued",
                "awaiting_required_inputs",
                "generating_profile",
              ]),
            ),
          )
          .for("update")
          .limit(1);
        if (openJob) {
          // A re-baseline while a job is still open: point the open job at
          // the NEW revision (and the NEW readiness pin) so the build never
          // consumes a stale one.
          await tx
            .update(brainCloneJobs)
            .set({
              profileRevision: version,
              assessmentVersions: { adaptiveProfileVersion: version, bankVersion: snapshot.bankVersion },
              policyVersion: finalizeCtx.set.policyHash,
              sourceSnapshotHash: finalSnap.snapshotHash,
              updatedAt: new Date().toISOString(),
            })
            .where(eq(brainCloneJobs.id, openJob.id));
        }
        if (!openJob) {
          const jobId = `bcj_${randomUUID()}`;
          const nowIso = new Date().toISOString();
          await tx.insert(brainCloneJobs).values({
            id: jobId,
            tenantId: learner.tenantId,
            learnerId: learner.id,
            profileRevision: version,
            status: "queued",
            assessmentVersions: {
              adaptiveProfileVersion: version,
              bankVersion: snapshot.bankVersion,
            },
            // ADR 0014 Decision 7: the readiness pin rides on the job so the
            // clone worker can recheck the exact policy + evidence snapshot
            // this finalization consumed.
            policyVersion: finalizeCtx.set.policyHash,
            sourceSnapshotHash: finalSnap.snapshotHash,
            createdBy: "assessment-svc:baseline-finalize",
            createdAt: nowIso,
            updatedAt: nowIso,
          });
          await tx.insert(brainCloneJobEvents).values({
            id: `bcje_${randomUUID()}`,
            jobId,
            tenantId: learner.tenantId,
            learnerId: learner.id,
            status: "queued",
            source: "assessment-svc:baseline-finalize",
            explanation: `Queued by baseline finalization (profile revision v${version}).`,
            profileRevision: version,
            createdAt: nowIso,
          });
        }
      }

      // 7) Mark the session FINALIZED — ONLY reached if every write above
      // succeeded (otherwise the whole transaction rolls back, finalizedAt
      // stays null, and the finalize is safely retryable). The exit ticket
      // (learner voice + break telemetry) rides in the session state so the
      // evidence ledger can cite it as learner self-report.
      //
      // `completedAt` keeps the run's own completion; the state written back
      // is the LOCKED state the placement was computed from (S2).
      stage = "session_finalize";
      const finalizedAt = finalizeClock;
      // Build once from the locked run. First response and retries share
      // exactly the same projection, even if approval or placement changes.
      // Per-subject calibration disclosure (WS5): the SAME 1.0 projection the
      // committed revision's placements carry, keyed canonically.
      let subjectPlacements: Record<string, FinalizeSubjectPlacement> | null = null;
      if (subjectMeasurements) {
        for (const [key, m] of Object.entries(subjectMeasurements)) {
          const precision = m.gradePrecision;
          if (!precision || m.record.theta === null) continue;
          (subjectPlacements ??= {})[key] = {
            theta: Math.round(m.record.theta * 10) / 10,
            independentItemCount: m.record.independentCount,
            calibration: precision.calibration,
            bandLabel: precision.bandLabel,
            exactGradeEquivalent: precision.exactGrade,
            precisionReason: precision.reason,
            precisionMethod: precision.method,
            cutScoreVersion: precision.cutScoreVersion,
            measuredInLanguage: measuredInLanguageOf(m.record, true) ?? PRE_KT4_MEASURED_LANGUAGE,
          };
        }
      }
      const response: FinalizePlacementResponse = {
        learnerId: learner.id,
        thetaPlacement: result.finalTheta,
        subjectThetas: hasSubjectThetas ? subjectThetas : null,
        subjectPlacements,
        profile: result.profile,
        itemsAdministered: result.itemsAdministered,
        dynamicAssessment: {
          retestedItems: final.supportedRetest.length,
          bySubject: retestSummaries,
        },
        adaptiveProfileId: written.id,
        adaptiveProfileVersion: version,
        finalizedAt: finalizedAt.toISOString(),
        alreadyFinalized: false,
        sessionId: row.id,
        // Written by this transaction with source_baseline_session_id = row.id.
        revisionMatchesSession: true,
        priorGoverningRevision: priorGoverning ?? null,
        placementLanguage: placementLanguageResult(lockedState.bankParams?.placementLanguage, measuredInLanguageBySubject(snapshot)),
      };
      await tx
        .update(adaptiveBaselineSessions)
        .set({
          status: "completed",
          completedAt,
          finalizedAt,
          updatedAt: finalizedAt,
          // The state machine's terminal step, recorded with the finalize
          // itself: the outcome, the bumped state version (a stale answer or
          // pause can no longer land on this row) and no collection hold.
          stateVersion: sql`${adaptiveBaselineSessions.stateVersion} + 1`,
          lastFinalizeOutcome: "finalized",
          lastFinalizeAt: finalizedAt,
          lastFinalizeRef: null,
          finalizeAttempts: sql`${adaptiveBaselineSessions.finalizeAttempts} + 1`,
          collectionHoldReason: null,
          collectionHoldAt: null,
          // Persist the bundle's coverage on the session in the SAME
          // transaction as its finalized state (contract §6). A non-Discovery
          // finalize leaves these NULL / 0 (never presented as a measured count).
          ...(discoveryBundle
            ? {
                coverage: discoveryCoverage,
                coverageBlueprintVersion: bundleBlueprintVersion(discoveryBundle),
                breaksTaken: discoveryBundle.breaksTaken,
              }
            : {}),
          state: {
            ...lockedState,
            finalizationReceipt: { version: 1, response },
            ...(exitTicket ? { exitTicket } : {}),
            // Estimator shadow record (GL-A5-3 remainder): both estimators
            // over the same evidence + which one served. The cutover
            // decision reads these across real sessions.
            estimatorShadow: {
              ...estimatorShadow,
              servingEstimator,
              servingEstimatorVersion,
              ...(servingFallbackReason ? { servingFallbackReason } : {}),
            },
          },
        })
        .where(eq(adaptiveBaselineSessions.id, row.id));

      // 7b) Durable baseline.finalized event — atomic with finalization.
      stage = "outbox";
      const finalizedPayload: BaselineLifecyclePayload = {
        learnerId: learner.id,
        sessionId: row.id,
        requirementSetId: finalizeCtx.set.id,
        requirementSetVersion: finalizeCtx.set.version,
        policyHash: finalizeCtx.set.policyHash,
        readinessSnapshotId: finalSnap.id,
      };
      await enqueueAdaptiveEvent(tx, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        eventType: EVENTS.BASELINE_FINALIZED,
        aggregateType: "adaptive_baseline_session",
        aggregateId: row.id,
        payload: finalizedPayload as unknown as Record<string, unknown>,
        sourceService: "assessment-svc",
        audience: "brain-svc",
        targetPath: BRAIN_READINESS_RECHECK_PATH,
        idempotencyKey: `baseline_finalized:${row.id}`,
      });
      // 7b') assessment.baseline.completed on the web event spine — atomic
      // with finalization and idempotent on the session id (a finalize that
      // lost the race replays above and never reaches here). The retired web
      // POST /api/learners/:id/baseline was its only publisher; the
      // server-scored completion is now the one source. Scored from the same
      // LOCKED answers the placement was computed from.
      await enqueueBaselineCompleted(tx, {
        tenantId: learner.tenantId ?? null,
        payload: baselineCompletedPayload({
          learnerId: learner.id,
          sessionId: row.id,
          answers: session.run?.state?.administered ?? [],
          itemFor: (itemId) => {
            const bankItem = resolveSnapshotItem(snapshot, itemId);
            return bankItem
              ? { subjectId: bankItem.baseline.subjectId ?? null, role: bankItem.role ?? null }
              : undefined;
          },
          functioningLevel: learner.functioningLevel,
        }),
      });

      // 7c) Audit event (rides in the txn so it's atomic with completion).
      stage = "audit";
      await emitAssessmentAudit({
        db: tx,
        request: request as any,
        eventType: "BASELINE_ASSESSMENT_COMPLETED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        details: {
          thetaPlacement: result.finalTheta,
          itemsAdministered: result.itemsAdministered,
          subjects: Object.keys(subjectThetas),
          adaptiveProfileVersion: version,
          // Which estimator produced the placement, and how far the shadow
          // estimator sat from it — the audit trail for the estimator-cutover
          // decision (GL-A5-3 remainder).
          estimator: servingEstimator,
          estimatorVersion: servingEstimatorVersion,
          estimatorShadowAbsDifference: estimatorShadow.absDifference,
          ...(servingFallbackReason ? { estimatorFallbackReason: servingFallbackReason } : {}),
          // Under which assessment capability the finalize was requested
          // (absent for the reconciliation worker).
          ...(input.actor ? { finalizedByCapability: input.actor.capability } : {}),
        },
      });

      return response;
    });
  } catch (err: any) {
    if (err instanceof GuardianConsentNotEffectiveError) {
      // Rolled back before anything was derived. The run is parked with every
      // response exactly as it was; an adult records consent, then the same
      // session finalizes.
      await parkForConsent(db, row.id);
      await recordFinalizeOutcome(db, row.id, "consent_required", null);
      await emitAssessmentAudit({
        db,
        request: request as any,
        eventType: "BASELINE_COLLECTION_PARKED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        resourceType: "adaptive_baseline_session",
        details: { reason: "guardian_consent_not_effective", on: "finalize" },
      });
      baselineFinalizeOutcomeTotal.increment(1, { outcome: "consent_required" });
      return { kind: "consent_required" };
    }
    if (err instanceof SessionNotFinalizableError) {
      log?.warn?.({ session_id: row.id, status: err.status }, "baseline_finalize_refused_not_unfinished_run");
      baselineFinalizeOutcomeTotal.increment(1, { outcome: "not_finalizable" });
      return { kind: "not_finalizable", status: err.status };
    }
    if (err instanceof LockedStateBankIntegrityError) {
      // The locked state no longer verifies against the pinned bank (drift /
      // swap): rolled back, nothing written — the same typed refusal as a
      // snapshot that fails to resolve.
      const ref = newSupportRef();
      log?.error?.({ err_message: err.causeMessage, session_id: row.id, ref }, "baseline_finalize_failed");
      baselineFinalizeOutcomeTotal.increment(1, { outcome: "bank_integrity" });
      await recordFinalizeOutcome(db, row.id, "bank_integrity", ref);
      return { kind: "bank_integrity", ref };
    }
    if (err instanceof BaselineFinalizeBlockedError) {
      for (const b of err.loaded.readiness.blockers) {
        baselineReadinessBlockedTotal.increment(1, { reason: b.code });
      }
      // The PINNED requirement set is no longer satisfied (mid-run
      // revocation / invalidated evidence). The transaction rolled back —
      // responses preserved, no placement, no clone job, session still
      // resumable. Persist the refusal snapshot OUTSIDE the failed tx so
      // the gate decision is durable, then park as pending_resolution.
      const blockedSnap = await persistReadinessSnapshot(db, {
        learner,
        readiness: err.loaded.readiness,
        trigger: "baseline_finalize",
        sessionId: row.id,
      });
      await emitAssessmentAudit({
        db,
        request: request as any,
        eventType: "BASELINE_FINALIZE_BLOCKED",
        tenantId: learner.tenantId ?? null,
        learnerId: learner.id,
        resourceId: row.id,
        resourceType: "adaptive_baseline_session",
        details: {
          readinessSnapshotId: blockedSnap.id,
          requirementSetId: err.loaded.set.id,
          requirementSetVersion: err.loaded.set.version,
          policyHash: err.loaded.set.policyHash,
          blockerCodes: err.loaded.readiness.blockers.map((b) => b.code),
        },
      });
      baselineFinalizeOutcomeTotal.increment(1, { outcome: "blocked" });
      await recordFinalizeOutcome(db, row.id, "blocked", null);
      return { kind: "blocked", readiness: err.loaded.readiness };
    }
    if (err instanceof BaselineGradeUnresolvableError) {
      // Recoverable, typed, and NOT finalized: the transaction rolled back
      // with every answer preserved. The fix is data (set the learner's
      // enrolled grade), after which the same session finalizes.
      const ref = newSupportRef();
      log?.warn?.(
        { learner_grade: err.gradeRaw, session_id: row.id, ref },
        "baseline_finalize_refused_unresolvable_grade",
      );
      baselineFinalizeOutcomeTotal.increment(1, { outcome: "grade_unresolvable" });
      await recordFinalizeOutcome(db, row.id, "grade_unresolvable", ref);
      return { kind: "grade_unresolvable", ref };
    }
    // The transaction rolled back — the session is NOT finalized and no
    // partial downstream state was persisted. This is an OBSERVABLE failure
    // state: the caller (or the reconciliation worker) can safely re-POST
    // finalize. The log carries the active stage + Postgres facts + build
    // sha; the client only ever sees the sanitized ref.
    const ref = newSupportRef();
    const facts = pgErrorFacts(err);
    log?.error?.(
      {
        request_id: input.requestId ?? null,
        session_id: row.id,
        learner_ref: learnerLogRef(learner.id),
        stage,
        sqlstate: facts.sqlstate,
        constraint: facts.constraint,
        table: facts.table,
        column: facts.column,
        build_sha: buildSha(),
        err_message: err?.message,
        ref,
      },
      "baseline_finalize_transaction_failed",
    );
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "failed" });
    baselineFinalizeFailureTotal.increment(1, { stage });
    // Best effort: a database that just failed the finalize may fail this
    // too, and the typed outcome must still reach the caller.
    try {
      await recordFinalizeOutcome(db, row.id, "failed", ref);
    } catch (recordErr: any) {
      log?.warn?.({ err_message: recordErr?.message, session_id: row.id }, "baseline_finalize_outcome_record_failed");
    }
    return { kind: "failed", stage, ref };
  }

  // If a concurrent finalize won the race, replay its persisted placement.
  if (committed === null) {
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "already_finalized" });
    return { kind: "already_finalized", response: await readFinalizedReplay(db, learner, row.id) };
  }

  baselineFinalizeOutcomeTotal.increment(1, { outcome: "finalized" });
  return { kind: "finalized", response: committed };
}
