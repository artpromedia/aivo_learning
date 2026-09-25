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
 */
import { createHash, randomUUID } from "node:crypto";
import {
  learnerProfiles,
  learnerAdaptiveProfiles,
  adaptiveBaselineSessions,
  brainProfileChanges,
  brainCloneJobs,
  brainCloneJobEvents,
  learnerSkillMastery,
  enqueueAdaptiveEvent,
} from "@aivo/db";
import { EVENTS, type BaselineLifecyclePayload } from "@aivo/events";
import { and, desc, eq, inArray } from "drizzle-orm";
import {
  loadBaselineReadiness,
  persistReadinessSnapshot,
  BaselineFinalizeBlockedError,
  writeEvidenceLinks,
  BRAIN_READINESS_RECHECK_PATH,
  type LoadedBaselineReadiness,
} from "./baseline-readiness.js";
import { emitAssessmentAudit } from "../lib/audit.js";
import { applyBaselineDeliveryLevel } from "./curriculum-alignment.js";
import { buildBaselineDecisionRecord } from "./baseline-decision-provenance.js";
import { resolveBaselineSnapshot } from "./baseline-bank-provider.js";
import { makeSnapshot, type BankSnapshot } from "./baseline-bank.js";
import {
  finalizeServerSession,
  hydrateServerSession,
  type ServingEstimator,
} from "./baseline-session.js";
import { composeAdaptiveProfileRow, writeAdaptiveProfile } from "./adaptive-profile-writer.js";
import { canonicalSubjectKey, normalizeGradeBand, resolveGradePrecision } from "@aivo/scoring";
import {
  baselineReadinessBlockedTotal,
  baselineFinalizeOutcomeTotal,
  baselineFinalizeFailureTotal,
} from "../lib/metrics.js";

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
  "adaptive_profile",
  "curriculum_alignment",
  "profile_change",
  "mastery_seed",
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

/** Postgres error facts (SQLSTATE/constraint/table) from a driver error or its cause. */
function pgErrorFacts(err: any): {
  sqlstate: string | null;
  constraint: string | null;
  table: string | null;
} {
  for (const e of [err, err?.cause, err?.originalError]) {
    if (e && typeof e.code === "string" && /^[0-9A-Z]{5}$/.test(e.code)) {
      return {
        sqlstate: e.code,
        constraint: typeof e.constraint === "string" ? e.constraint : null,
        table: typeof e.table === "string" ? e.table : null,
      };
    }
  }
  return { sqlstate: null, constraint: null, table: null };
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
}

export type FinalizeOutcome =
  | { kind: "finalized"; response: FinalizePlacementResponse }
  | { kind: "already_finalized"; response: FinalizePlacementResponse }
  | { kind: "blocked"; readiness: LoadedBaselineReadiness["readiness"] }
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
}

/** Latest canonical profile revision for a learner (id + version), if any. */
async function latestProfileRevision(db: any, learnerId: string) {
  const [rev] = await db
    .select({
      id: learnerAdaptiveProfiles.id,
      profileVersion: learnerAdaptiveProfiles.profileVersion,
    })
    .from(learnerAdaptiveProfiles)
    .where(eq(learnerAdaptiveProfiles.learnerId, learnerId))
    .orderBy(desc(learnerAdaptiveProfiles.profileVersion))
    .limit(1);
  return rev ?? null;
}

/** Idempotent replay: the persisted placement + profile revision + finalizedAt. */
async function readFinalizedReplay(
  db: any,
  learner: any,
  sessionId: string,
): Promise<FinalizePlacementResponse> {
  const [p] = await db
    .select()
    .from(learnerProfiles)
    .where(eq(learnerProfiles.learnerId, learner.id))
    .limit(1);
  const rev = await latestProfileRevision(db, learner.id);
  const [sess] = await db
    .select({ finalizedAt: adaptiveBaselineSessions.finalizedAt })
    .from(adaptiveBaselineSessions)
    .where(eq(adaptiveBaselineSessions.id, sessionId))
    .limit(1);
  const finalizedAt = sess?.finalizedAt ?? null;
  return {
    learnerId: learner.id,
    thetaPlacement: p?.thetaPlacement ?? null,
    subjectThetas: p?.subjectThetas ?? null,
    itemsAdministered: p?.itemsAdministered ?? null,
    adaptiveProfileId: rev?.id ?? null,
    adaptiveProfileVersion: rev?.profileVersion ?? null,
    finalizedAt:
      finalizedAt instanceof Date ? finalizedAt.toISOString() : (finalizedAt as string | null),
    alreadyFinalized: true,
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

  const persisted = row.state as any;
  const session = hydrateServerSession(persisted);
  let snapshot!: BankSnapshot;
  let final!: ReturnType<typeof finalizeServerSession>;
  try {
    snapshot = persisted.generatedBank
      ? makeSnapshot(persisted.generatedBank)
      : await resolveBaselineSnapshot(db, { learnerId: learner.id, ...persisted.bankParams });
    final = finalizeServerSession({ session, snapshot, estimator });
  } catch (err: any) {
    const ref = newSupportRef();
    log?.error?.({ err_message: err?.message, session_id: row.id, ref }, "baseline_finalize_failed");
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "bank_integrity" });
    return { kind: "bank_integrity", ref };
  }

  const {
    result,
    subjectThetas,
    retestSummaries,
    subjectItemCounts,
    supportedRetest,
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

  // ATOMIC FINALIZATION. Every required downstream write — learner profile,
  // canonical adaptive profile, curriculum delivery level, decision
  // provenance, per-subject mastery placement, clone job, session status,
  // outbox event, and the audit event — runs inside ONE transaction. If ANY
  // of them fails the transaction rolls back, so the session is NEVER marked
  // finalized on a partial write. The caller can safely retry; a concurrent
  // finalize serializes on the FOR UPDATE row lock and then replays
  // idempotently.
  let stage: FinalizeStage = "readiness_recheck";
  let committed: { profileId: string; profileVersion: number; finalizedAt: string } | null = null;
  try {
    committed = await db.transaction(async (tx: any) => {
      // Lock the session row so concurrent finalizes serialize.
      const [locked] = await tx
        .select({ finalizedAt: adaptiveBaselineSessions.finalizedAt })
        .from(adaptiveBaselineSessions)
        .where(eq(adaptiveBaselineSessions.id, row.id))
        .for("update")
        .limit(1);
      if (locked?.finalizedAt != null) {
        // A peer already finalized while we waited on the lock — replay.
        return null;
      }

      // 0) CARE-TEAM FINALIZE GATE (ADR 0014 Decision 3). Re-evaluate the
      // PINNED requirement set (the policy this run started under — legacy
      // null-pin sessions fall back to the ACTIVE set). Finalize is ALWAYS
      // strict: a mid-run revocation or policy edit that broke a required
      // input aborts the WHOLE transaction via a typed error — no placement,
      // no clone job, no session completion — and the caller parks the run
      // as a resumable pending_resolution 409 with every learner response
      // preserved.
      stage = "readiness_recheck";
      const finalizeCtx = await loadBaselineReadiness(tx, {
        learnerId: learner.id,
        requirementSetId: (row as any).requirementSetId ?? undefined,
      });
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
          baselineCompletedAt: new Date(),
          updatedAt: new Date(),
        })
        .onConflictDoUpdate({
          target: learnerProfiles.learnerId,
          set: {
            thetaPlacement: result.finalTheta,
            subjectThetas: hasSubjectThetas ? subjectThetas : null,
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
        subjectThetas,
        retestSummaries,
        subjectItemCounts,
        readingDifficulty: session.run.state.readingDifficulty,
        // Carried from the pre-run access check through the session state,
        // so the finalized profile records what the learner actually chose
        // instead of a hardcoded neutral default.
        accessPreferences: persisted.accessPreferences,
        // Adult/official access evidence loaded at start (with row-level
        // provenance) — the legitimate source for requiresAAC etc.
        accessContext: persisted.accessContext,
        now: new Date().toISOString(),
        // Measurement-method provenance (WS5) — persisted as first-class
        // columns on the revision so the family view can disclose how the
        // placements were measured and against which calibrated bank.
        assessmentMethod: `adaptive-baseline-2pl/${servingEstimatorVersion}`,
        calibrationVersion: `${snapshot.bankId}@${snapshot.bankVersion}`,
      });
      if (!composed) {
        throw new BaselineGradeUnresolvableError(learner.gradeLevel ?? null);
      }
      const written = await writeAdaptiveProfile(tx, composed);
      // Read-after-write invariant: the revision just appended must come back
      // as the learner's latest — inside the same transaction, so a silent
      // write anomaly (RLS filtering the row away, a trigger rewriting it)
      // aborts finalization instead of committing an unreadable profile.
      const readBack = await latestProfileRevision(tx, learner.id);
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
      const applied = await applyBaselineDeliveryLevel(tx, log, {
        learnerId: learner.id,
        theta: result.finalTheta,
        subjectThetas: hasSubjectThetas ? subjectThetas : null,
      });
      const patch =
        (applied as { patch?: { deliveryLevel?: string; gradeBand?: string } } | null)?.patch ??
        null;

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
      stage = "mastery_seed";
      if (learner.tenantId) {
        for (const [subject, theta] of Object.entries(subjectThetas)) {
          const t = Number(theta);
          const pMastery = 1 / (1 + Math.exp(-t));
          const skillId = `baseline:${subject}`;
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
              nObs: subjectItemCounts?.[subject] ?? 0,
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
                nObs: subjectItemCounts?.[subject] ?? 0,
                modelVersion: "baseline-v2",
                updatedAt: new Date(),
              },
            });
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
          .limit(1);
        if (openJob) {
          // A re-baseline while a job is still open: point the open job at
          // the NEW revision (and the NEW readiness pin) so the build never
          // consumes a stale one.
          await tx
            .update(brainCloneJobs)
            .set({
              profileRevision: version,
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
      stage = "session_finalize";
      const finalizedAt = new Date();
      await tx
        .update(adaptiveBaselineSessions)
        .set({
          status: "completed",
          completedAt: finalizedAt,
          finalizedAt,
          updatedAt: finalizedAt,
          state: {
            ...(row.state as any),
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
        },
      });

      return {
        profileId: written.id,
        profileVersion: version,
        finalizedAt: finalizedAt.toISOString(),
      };
    });
  } catch (err: any) {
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
        build_sha: buildSha(),
        err_message: err?.message,
        ref,
      },
      "baseline_finalize_transaction_failed",
    );
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "failed" });
    baselineFinalizeFailureTotal.increment(1, { stage });
    return { kind: "failed", stage, ref };
  }

  // If a concurrent finalize won the race, replay its persisted placement.
  if (committed === null) {
    baselineFinalizeOutcomeTotal.increment(1, { outcome: "already_finalized" });
    return { kind: "already_finalized", response: await readFinalizedReplay(db, learner, row.id) };
  }

  baselineFinalizeOutcomeTotal.increment(1, { outcome: "finalized" });
  // Per-subject calibration disclosure (WS5): computed from the same thetas
  // and item counts the committed revision recorded, keyed canonically.
  const enrolledBandForPrecision = normalizeGradeBand(learner.gradeLevel ?? null);
  let subjectPlacements: Record<string, FinalizeSubjectPlacement> | null = null;
  if (enrolledBandForPrecision && hasSubjectThetas) {
    subjectPlacements = {};
    for (const [rawKey, theta] of Object.entries(subjectThetas)) {
      const key = canonicalSubjectKey(rawKey) ?? rawKey;
      const itemCount = subjectItemCounts?.[key] ?? subjectItemCounts?.[rawKey] ?? 0;
      const precision = resolveGradePrecision({
        subjectKey: key,
        theta,
        independentItemCount: itemCount,
        enrolledBand: enrolledBandForPrecision,
      });
      subjectPlacements[key] = {
        theta,
        independentItemCount: itemCount,
        calibration: precision.calibration,
        bandLabel: precision.bandLabel,
        exactGradeEquivalent: precision.exactGrade,
        precisionReason: precision.reason,
        precisionMethod: precision.method,
        cutScoreVersion: precision.cutScoreVersion,
      };
    }
  }
  return {
    kind: "finalized",
    response: {
      learnerId: learner.id,
      thetaPlacement: result.finalTheta,
      subjectThetas: hasSubjectThetas ? subjectThetas : null,
      subjectPlacements,
      profile: result.profile,
      itemsAdministered: result.itemsAdministered,
      dynamicAssessment: {
        retestedItems: supportedRetest.length,
        bySubject: retestSummaries,
      },
      adaptiveProfileId: committed.profileId,
      adaptiveProfileVersion: committed.profileVersion,
      finalizedAt: committed.finalizedAt,
      alreadyFinalized: false,
    },
  };
}
