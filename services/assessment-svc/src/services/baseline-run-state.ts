/**
 * The discovery run's durable state machine (migration 0394).
 *
 *   in_progress ──last answer──▶ awaiting_finalization ──finalize──▶ completed
 *        │                                │                         (finalized_at)
 *        └────────── abandoned ◀──────────┘   (superseded; answers stay)
 *
 * ONE UNFINISHED RUN PER LEARNER (the database's partial unique index over
 * in_progress + awaiting_finalization). Every caller that would open a run
 * asks for the learner's exact unfinished run first and never offers a second.
 *
 * Two facts ride BESIDE the status, on purpose:
 *   - the COLLECTION HOLD: a write was refused because guardian consent is not
 *     effective. The run is parked — responses stay, nothing more is scored —
 *     and the hold clears on the next permitted write. Collection state and
 *     the consent recheck are independent.
 *   - the LAST FINALIZE OUTCOME: blocked / consent_required / bank_integrity /
 *     grade_unresolvable / failed, with its support ref, so a read can tell
 *     "responses complete" from "blocked finalize" without retrying the write.
 *
 * CONSENT GATE. `assertConsentForCollection` takes a per-learner advisory lock
 * and then reads the canonical consents ledger, inside the caller's write
 * transaction. The trigger `aivo_baseline_consent_gate` takes the same lock in
 * the transaction that changes a child_data_collection row. So a write either
 * commits before a withdrawal does, or waits, reads the withdrawal and is
 * refused: no answer is scored after a withdrawal has committed.
 *
 * LOCK ORDER (every discovery write): consent gate lock → session row →
 * (finalize only) the profile revision writers' lock.
 */
import { and, desc, eq, inArray, isNull, sql } from "drizzle-orm";
import {
  adaptiveBaselineSessions,
  adaptiveBaselineSessionStateReconciliations,
  selectGoverningRevision,
  selectRevisionForBaselineSession,
  BASELINE_UNFINISHED_STATUSES,
  type BaselineFinalizeOutcome,
} from "@aivo/db";
import { hasActiveGuardianConsent } from "./baseline-readiness.js";
import { isOneInProgressViolation } from "./baseline-one-in-progress.js";

/** The one collection-hold reason (schema BASELINE_COLLECTION_HOLD_REASONS). */
export const CONSENT_HOLD_REASON = "guardian_consent_not_effective" as const;

/** Typed code for a write refused because guardian consent is not effective. */
export const GUARDIAN_CONSENT_REQUIRED = "guardian_consent_required";

/** Typed code: the run's responses are complete and it awaits its finalize. */
export const BASELINE_AWAITING_FINALIZATION = "baseline_awaiting_finalization";

/** Typed code: the session row moved since it was read (optimistic concurrency). */
export const BASELINE_STATE_CONFLICT = "baseline_session_state_conflict";

export const UNFINISHED_STATUSES: readonly string[] = BASELINE_UNFINISHED_STATUSES;

/** Thrown inside a write transaction when guardian consent is not effective. */
export class GuardianConsentNotEffectiveError extends Error {
  readonly code = GUARDIAN_CONSENT_REQUIRED;
  constructor() {
    super(GUARDIAN_CONSENT_REQUIRED);
    this.name = "GuardianConsentNotEffectiveError";
  }
}

/** Thrown inside a write transaction when the session row moved since it was read. */
export class BaselineStateConflictError extends Error {
  readonly code = BASELINE_STATE_CONFLICT;
  constructor() {
    super(BASELINE_STATE_CONFLICT);
    this.name = "BaselineStateConflictError";
  }
}

/**
 * The per-learner consent gate lock (transaction-scoped). The same key the
 * `aivo_baseline_consent_gate` trigger takes: the two-key form, its own lock
 * space apart from the revision writers' single-key locks.
 */
export async function lockBaselineConsentGate(tx: any, learnerId: string): Promise<void> {
  await tx.execute(
    sql`SELECT pg_advisory_xact_lock(hashtext('aivo.baseline_consent_gate'), hashtext(${learnerId}::text))`,
  );
}

/**
 * Inside a write transaction, BEFORE any write: take the gate lock, then read
 * consent. Throws `GuardianConsentNotEffectiveError` (the caller rolls back,
 * parks the run and answers the typed refusal).
 */
export async function assertConsentForCollection(
  tx: any,
  learner: { id: string; userId?: string | null },
): Promise<void> {
  await lockBaselineConsentGate(tx, learner.id);
  const active = await hasActiveGuardianConsent(tx, { id: learner.id, userId: learner.userId ?? null });
  if (!active) throw new GuardianConsentNotEffectiveError();
}

/**
 * Park an unfinished run after a consent-refused write. Idempotent: an
 * existing hold keeps its original time. Never changes status, state or the
 * state version — the responses already given stay exactly as they are.
 */
export async function parkForConsent(db: any, sessionId: string): Promise<void> {
  const now = new Date();
  await db
    .update(adaptiveBaselineSessions)
    .set({ collectionHoldReason: CONSENT_HOLD_REASON, collectionHoldAt: now })
    .where(
      and(
        eq(adaptiveBaselineSessions.id, sessionId),
        inArray(adaptiveBaselineSessions.status, [...UNFINISHED_STATUSES]),
        isNull(adaptiveBaselineSessions.collectionHoldReason),
      ),
    );
}

/** Clear a hold on a permitted write (a no-op when there is none). */
export async function clearCollectionHold(tx: any, sessionId: string): Promise<void> {
  await tx
    .update(adaptiveBaselineSessions)
    .set({ collectionHoldReason: null, collectionHoldAt: null })
    .where(eq(adaptiveBaselineSessions.id, sessionId));
}

/** The 409 body for a write refused because guardian consent is not effective. */
export function consentRequiredBody(sessionId: string | null) {
  return {
    error: GUARDIAN_CONSENT_REQUIRED,
    code: GUARDIAN_CONSENT_REQUIRED,
    action: "record_consent",
    retryable: false,
    // Neutral handoff state for the learner surface: nothing was lost, an
    // adult has something to do.
    state: "parked",
    ...(sessionId ? { sessionId, responsesPreserved: true } : {}),
  } as const;
}

/** Record a finalize attempt's outcome on the session (never touches state). */
export async function recordFinalizeOutcome(
  db: any,
  sessionId: string,
  outcome: BaselineFinalizeOutcome,
  ref: string | null,
): Promise<void> {
  await db
    .update(adaptiveBaselineSessions)
    .set({
      lastFinalizeOutcome: outcome,
      lastFinalizeAt: new Date(),
      lastFinalizeRef: ref,
      finalizeAttempts: sql`${adaptiveBaselineSessions.finalizeAttempts} + 1`,
    })
    .where(eq(adaptiveBaselineSessions.id, sessionId));
}

/**
 * The learner's ONE unfinished run (in_progress or awaiting_finalization), or
 * null. The partial unique index guarantees at most one.
 */
export async function findUnfinishedSession(db: any, learnerId: string): Promise<any | null> {
  const [row] = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.learnerId, learnerId),
        inArray(adaptiveBaselineSessions.status, [...UNFINISHED_STATUSES]),
      ),
    )
    .orderBy(desc(adaptiveBaselineSessions.startedAt))
    .limit(1);
  return row ?? null;
}

/**
 * Apply migration 0394's deterministic mapping to ONE learner at run time.
 *
 * An assessment-svc image built before 0394 still writes status='completed'
 * (finalized_at NULL) on a run's last answer; during a rollout such a row can
 * appear after the migration ran. This is the same rule, for that learner:
 *
 *   1. candidates: finalized_at IS NULL and (in_progress | awaiting_finalization
 *      | completed with a server-scored state);
 *   2. a completed candidate with a later-completed FINALIZED run → abandoned;
 *   3. of the rest the most recently active run stays, the others → abandoned;
 *   4. the run that stays, when 'completed', → awaiting_finalization.
 *
 * Every change is recorded in adaptive_baseline_session_state_reconciliations.
 * Returns the number of rows changed. A concurrent writer that wins the
 * unfinished-run index leaves this a no-op for now (the next call decides on
 * the rows as they then are).
 */
export async function normalizeLegacyUnfinalized(
  db: any,
  learnerId: string,
  source: "reconciliation_worker" | "baseline_start",
): Promise<number> {
  // Cheap existence probe first: almost every learner has no such row.
  const probe = await db.execute(sql`
    SELECT 1 FROM adaptive_baseline_sessions
     WHERE learner_id = ${learnerId} AND status = 'completed' AND finalized_at IS NULL AND state ? 'bankRef'
     LIMIT 1`);
  if (((probe.rows ?? probe) as unknown[]).length === 0) return 0;
  try {
    return await db.transaction(async (tx: any) => {
      const result = await tx.execute(sql`
        WITH candidates AS (
          SELECT s.id, s.tenant_id, s.learner_id, s.status, s.updated_at, s.started_at, s.created_at,
                 s.status = 'completed' AND EXISTS (
                   SELECT 1 FROM adaptive_baseline_sessions f
                    WHERE f.learner_id = s.learner_id
                      AND f.finalized_at IS NOT NULL
                      AND COALESCE(f.completed_at, f.finalized_at) > COALESCE(s.completed_at, s.updated_at)
                 ) AS superseded
            FROM adaptive_baseline_sessions s
           WHERE s.learner_id = ${learnerId}
             AND s.finalized_at IS NULL
             AND (s.status IN ('in_progress', 'awaiting_finalization')
                  OR (s.status = 'completed' AND s.state ? 'bankRef'))
           FOR UPDATE
        ), ranked AS (
          SELECT c.*,
                 first_value(c.id) OVER w AS kept_session_id,
                 row_number() OVER w AS rn
            FROM candidates c
           WHERE NOT c.superseded
          WINDOW w AS (ORDER BY c.updated_at DESC, c.started_at DESC, c.created_at DESC, c.id DESC)
        ), decisions AS (
          SELECT c.id, c.tenant_id, c.learner_id, c.status, c.updated_at,
                 NULL::uuid AS kept_session_id, 'abandoned'::varchar AS new_status,
                 'superseded_by_finalized_run'::varchar AS reason, 0 AS step
            FROM candidates c WHERE c.superseded
          UNION ALL
          SELECT r.id, r.tenant_id, r.learner_id, r.status, r.updated_at,
                 r.kept_session_id, 'abandoned', 'older_unfinished_run', 0
            FROM ranked r WHERE r.rn > 1
          UNION ALL
          SELECT r.id, r.tenant_id, r.learner_id, r.status, r.updated_at,
                 r.kept_session_id, 'awaiting_finalization', 'responses_complete_unfinalized', 1
            FROM ranked r WHERE r.rn = 1 AND r.status = 'completed'
        )
        SELECT id, tenant_id, learner_id, status, updated_at, kept_session_id, new_status, reason
          FROM decisions ORDER BY step`);
      const decisions = (result.rows ?? result) as Array<{
        id: string;
        tenant_id: string;
        learner_id: string;
        status: string;
        updated_at: Date;
        kept_session_id: string | null;
        new_status: string;
        reason: string;
      }>;
      // Abandons first (step 0), so the run that stays can enter the index.
      for (const d of decisions) {
        await tx.insert(adaptiveBaselineSessionStateReconciliations).values({
          sessionId: d.id,
          tenantId: d.tenant_id,
          learnerId: d.learner_id,
          keptSessionId: d.kept_session_id,
          previousStatus: d.status,
          previousUpdatedAt: new Date(d.updated_at),
          newStatus: d.new_status,
          reason: d.reason,
          source,
        });
        await tx
          .update(adaptiveBaselineSessions)
          .set({ status: d.new_status, updatedAt: new Date() })
          .where(eq(adaptiveBaselineSessions.id, d.id));
      }
      return decisions.length;
    });
  } catch (err) {
    if (isOneInProgressViolation(err)) return 0;
    throw err;
  }
}

/** What a reader may say about a run's finalization. */
export type BaselineFinalizationPhase =
  /** Answers are still being collected. */
  | "collecting"
  /** Every response is saved; the finalize has not committed. */
  | "pending"
  /** The last finalize was refused by the readiness policy. */
  | "blocked"
  /** A write was refused because guardian consent is not effective. */
  | "parked"
  /** The last finalize failed for a reason an adult must resolve (grade, bank). */
  | "needs_resolution"
  /** A revision for THIS run exists. */
  | "finalized"
  | "abandoned";

export interface BaselineFinalizationStatus {
  sessionId: string;
  status: string;
  phase: BaselineFinalizationPhase;
  stateVersion: number;
  completedAt: string | null;
  finalizedAt: string | null;
  /**
   * The revision finalized from THIS session, or null until one exists. Never
   * another run's revision: a client must not read a prior profile as this
   * run's result.
   */
  revision: { id: string; profileVersion: number; guardianReviewStatus: string | null } | null;
  /**
   * The learner's governing revision when it is NOT this session's — the
   * profile that keeps governing existing learning while this run is
   * unfinished. Null when there is none or when it is this run's own.
   */
  priorGoverningRevision: { id: string; profileVersion: number; sourceBaselineSessionId: string | null } | null;
  lastFinalize: { outcome: string; at: string | null; ref: string | null; attempts: number } | null;
  collectionHold: { reason: string; at: string | null } | null;
  /** The readiness policy the run started under (finalize re-evaluates THIS). */
  policyPin: {
    requirementSetId: string | null;
    requirementSetVersion: number | null;
    policyHash: string | null;
    readinessSnapshotId: string | null;
  };
  /** The exact pool the run measures against. */
  pool: {
    bankId: string | null;
    bankVersion: string | null;
    itemPoolSnapshotHash: string | null;
    selectionVersion: string | null;
    coverageBlueprintVersion: string | null;
  };
  startedBy: { capability: string | null };
  learnerAssent: { recorded: boolean; at: string | null; capability: string | null };
}

const iso = (v: unknown): string | null =>
  v == null ? null : v instanceof Date ? v.toISOString() : new Date(v as string).toISOString();

function phaseOf(row: any): BaselineFinalizationPhase {
  if (row.status === "abandoned") return "abandoned";
  if (row.finalizedAt != null) return "finalized";
  if (row.status === "completed") {
    // finalized_at NULL: a server-scored run an older image left 'completed'
    // during a rollout is still pending; a client-authoritative completion
    // (no bankRef) is finished and never a finalization candidate.
    const serverScored = !!row.state && typeof row.state === "object" && "bankRef" in (row.state as object);
    return serverScored ? "pending" : "finalized";
  }
  if (row.collectionHoldReason) return "parked";
  if (row.status === "in_progress") return "collecting";
  switch (row.lastFinalizeOutcome) {
    case "blocked":
      return "blocked";
    case "consent_required":
      return "parked";
    case "grade_unresolvable":
    case "bank_integrity":
      return "needs_resolution";
    default:
      return "pending";
  }
}

/**
 * The exact finalization status of one session, re-read from canonical rows.
 * `revision` is this session's own (source_baseline_session_id); the learner's
 * governing revision is reported separately when it belongs to another run.
 */
export async function readFinalizationStatus(
  db: any,
  learner: { id: string; tenantId: string | null },
  row: any,
): Promise<BaselineFinalizationStatus> {
  const own = learner.tenantId
    ? await selectRevisionForBaselineSession(db, {
        tenantId: learner.tenantId,
        learnerId: learner.id,
        sessionId: row.id,
      })
    : null;
  const governing = learner.tenantId
    ? await selectGoverningRevision(db, { tenantId: learner.tenantId, learnerId: learner.id })
    : null;
  const state = (row.state ?? {}) as {
    bankRef?: { bankId?: string; bankVersion?: string; itemPoolSnapshotHash?: string };
    bankParams?: { selectionVersion?: string };
  };
  return {
    sessionId: row.id,
    status: row.status,
    phase: phaseOf(row),
    stateVersion: Number(row.stateVersion ?? 0),
    completedAt: iso(row.completedAt),
    finalizedAt: iso(row.finalizedAt),
    revision: own
      ? {
          id: own.id,
          profileVersion: own.profileVersion,
          guardianReviewStatus: (own as { guardianReviewStatus?: string | null }).guardianReviewStatus ?? null,
        }
      : null,
    priorGoverningRevision:
      governing && governing.id !== own?.id
        ? {
            id: governing.id,
            profileVersion: governing.profileVersion,
            sourceBaselineSessionId:
              (governing as { sourceBaselineSessionId?: string | null }).sourceBaselineSessionId ?? null,
          }
        : null,
    lastFinalize: row.lastFinalizeOutcome
      ? {
          outcome: row.lastFinalizeOutcome,
          at: iso(row.lastFinalizeAt),
          ref: row.lastFinalizeRef ?? null,
          attempts: Number(row.finalizeAttempts ?? 0),
        }
      : null,
    collectionHold: row.collectionHoldReason
      ? { reason: row.collectionHoldReason, at: iso(row.collectionHoldAt) }
      : null,
    policyPin: {
      requirementSetId: row.requirementSetId ?? null,
      requirementSetVersion: row.requirementSetVersion ?? null,
      policyHash: row.policyHash ?? null,
      readinessSnapshotId: row.readinessSnapshotId ?? null,
    },
    pool: {
      bankId: state.bankRef?.bankId ?? null,
      bankVersion: state.bankRef?.bankVersion != null ? String(state.bankRef.bankVersion) : null,
      itemPoolSnapshotHash: state.bankRef?.itemPoolSnapshotHash ?? null,
      selectionVersion: state.bankParams?.selectionVersion ?? null,
      coverageBlueprintVersion: row.coverageBlueprintVersion ?? null,
    },
    startedBy: { capability: row.startedByCapability ?? null },
    learnerAssent: {
      recorded: row.learnerAssentAt != null,
      at: iso(row.learnerAssentAt),
      capability: row.learnerAssentCapability ?? null,
    },
  };
}

/**
 * The session a finalization-status read is about: the named one (it must be
 * this learner's), else the unfinished run, else the latest finalized run.
 */
export async function selectStatusSession(db: any, learnerId: string, sessionId?: string): Promise<any | null> {
  if (sessionId) {
    const [named] = await db
      .select()
      .from(adaptiveBaselineSessions)
      .where(and(eq(adaptiveBaselineSessions.id, sessionId), eq(adaptiveBaselineSessions.learnerId, learnerId)))
      .limit(1);
    return named ?? null;
  }
  const unfinished = await findUnfinishedSession(db, learnerId);
  if (unfinished) return unfinished;
  const [latest] = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(and(eq(adaptiveBaselineSessions.learnerId, learnerId), eq(adaptiveBaselineSessions.status, "completed")))
    // NULLS LAST: a finalized run before a legacy client-authoritative
    // completion (finalized_at NULL), which DESC alone would put first.
    .orderBy(sql`${adaptiveBaselineSessions.finalizedAt} DESC NULLS LAST`, desc(adaptiveBaselineSessions.startedAt))
    .limit(1);
  return latest ?? null;
}

/** Learners holding a row an older image left `completed` and unfinalized (rollout window). */
export async function learnersWithLegacyUnfinalized(db: any, limit: number): Promise<string[]> {
  const result = await db.execute(sql`
    SELECT DISTINCT learner_id FROM adaptive_baseline_sessions
     WHERE status = 'completed' AND finalized_at IS NULL AND state ? 'bankRef'
     LIMIT ${limit}`);
  return ((result.rows ?? result) as Array<{ learner_id: string }>).map((r) => r.learner_id);
}
