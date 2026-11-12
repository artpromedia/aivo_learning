/**
 * Baseline finalize reconciliation (red-team AIVO P0, section I).
 *
 * A baseline run whose answers are all saved can still fail its finalize
 * transaction (database drift, transient outage) — leaving the session
 * status="completed" with finalizedAt NULL and the parent staring at a retry
 * card. The 500 finalize_failed response has always promised "a
 * reconciliation retry can safely re-POST finalize"; this worker is that
 * retry. It sweeps completed-but-unfinalized sessions that have sat past a
 * grace window and re-runs the SAME idempotent finalizer the route uses:
 *
 *   - readiness policy is RE-CHECKED inside the transaction (a blocked
 *     session parks as pending_resolution exactly as a client retry would);
 *   - answers are never re-scored — θ replays deterministically from the
 *     stored responses;
 *   - duplicate profile revisions are impossible: an already-finalized
 *     session replays, and concurrent attempts serialize on the row lock.
 *
 * The grace window keeps the worker out of the way of a live client retry;
 * the sweep is bounded per tick and fleet-safe via the startSafeCron
 * advisory lock in index.ts.
 *
 * Migration 0394 changes what it sweeps:
 *
 *   - the candidates are runs AWAITING FINALIZATION (status
 *     'awaiting_finalization'), the durable state the last /respond now
 *     writes. Before, it swept every status='completed' row with no
 *     finalized_at — which also matched the retired client-authoritative
 *     route's completions (they never set finalized_at and can never
 *     finalize) and a superseded run whose evidence was older than a newer
 *     revision;
 *   - a server-scored run an image built before 0394 left 'completed' during
 *     a rollout is first mapped by 0394's own deterministic rule
 *     (normalizeLegacyUnfinalized), then swept like any other;
 *   - the sweep is FAIR: least recently attempted first (every attempt stamps
 *     last_finalize_at). Ordered by updated_at alone, a batch of runs that
 *     honestly cannot finalize yet (blocked by policy, parked for consent)
 *     stayed at the head forever and starved every run behind them;
 *   - consent is rechecked by the finalizer: a run whose guardian consent is
 *     no longer effective parks, and finalizes on a later sweep once an adult
 *     has recorded consent again.
 */
import { adaptiveBaselineSessions, learners } from "@aivo/db";
import { and, asc, eq, isNull, lt, sql } from "drizzle-orm";
import { learnersWithLegacyUnfinalized, normalizeLegacyUnfinalized } from "../services/baseline-run-state.js";
import {
  finalizeBaselineSession,
  serviceAuditRequest,
  type FinalizeOutcome,
} from "../services/baseline-finalizer.js";
import type { ServingEstimator } from "../services/baseline-session.js";
import { baselineFinalizeReconcileTotal } from "../lib/metrics.js";
import { randomUUID } from "node:crypto";

const DEFAULT_GRACE_MINUTES = 10;
const DEFAULT_BATCH_LIMIT = 20;

export interface ReconcileStats {
  scanned: number;
  finalized: number;
  alreadyFinalized: number;
  blocked: number;
  /** Guardian consent not effective: parked, retried on a later sweep. */
  parked: number;
  failed: number;
  skipped: number;
  /** Rows an older image left 'completed' that this sweep mapped (0394's rule). */
  normalized: number;
}

export async function reconcileUnfinalizedBaselinesOnce(
  db: any,
  log: any,
  opts: {
    estimator: ServingEstimator;
    graceMinutes?: number;
    limit?: number;
  },
): Promise<ReconcileStats> {
  const grace = opts.graceMinutes ?? DEFAULT_GRACE_MINUTES;
  const limit = opts.limit ?? DEFAULT_BATCH_LIMIT;
  const cutoff = new Date(Date.now() - grace * 60_000);
  const runId = `reconcile_${randomUUID().slice(0, 8)}`;

  // Rollout window: map any run an older image left 'completed' and
  // unfinalized, so it is swept below as awaiting finalization (or abandoned
  // when a newer run superseded it). Bounded like the sweep itself.
  let normalized = 0;
  for (const learnerId of await learnersWithLegacyUnfinalized(db, limit)) {
    try {
      normalized += await normalizeLegacyUnfinalized(db, learnerId, "reconciliation_worker");
    } catch (err: any) {
      log?.warn?.({ err_message: err?.message }, "baseline_finalize_reconcile_normalize_failed");
    }
  }

  const rows = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.status, "awaiting_finalization"),
        isNull(adaptiveBaselineSessions.finalizedAt),
        lt(adaptiveBaselineSessions.updatedAt, cutoff),
      ),
    )
    // Least recently attempted first (never-attempted before any attempted),
    // so runs that cannot finalize yet never starve the ones behind them.
    .orderBy(
      sql`${adaptiveBaselineSessions.lastFinalizeAt} ASC NULLS FIRST`,
      asc(adaptiveBaselineSessions.updatedAt),
    )
    .limit(limit);

  const stats: ReconcileStats = {
    scanned: rows.length,
    finalized: 0,
    alreadyFinalized: 0,
    blocked: 0,
    parked: 0,
    failed: 0,
    skipped: 0,
    normalized,
  };

  for (const row of rows) {
    const [learner] = await db
      .select()
      .from(learners)
      .where(eq(learners.id, row.learnerId))
      .limit(1);
    if (!learner) {
      // Orphaned session (learner deleted) — nothing to finalize into.
      stats.skipped += 1;
      baselineFinalizeReconcileTotal.increment(1, { outcome: "skipped" });
      continue;
    }
    let outcome: FinalizeOutcome;
    try {
      outcome = await finalizeBaselineSession({
        db,
        learner,
        row,
        estimator: opts.estimator,
        request: serviceAuditRequest(log, "assessment-svc:baseline-reconciliation"),
        log,
        requestId: runId,
      });
    } catch (err: any) {
      // The finalizer maps its own failures to typed outcomes; anything that
      // still throws here is unexpected — count it and keep sweeping.
      log?.error?.(
        { session_id: row.id, err_message: err?.message },
        "baseline_finalize_reconcile_unexpected_error",
      );
      stats.failed += 1;
      baselineFinalizeReconcileTotal.increment(1, { outcome: "failed" });
      continue;
    }
    baselineFinalizeReconcileTotal.increment(1, { outcome: outcome.kind });
    switch (outcome.kind) {
      case "finalized":
        stats.finalized += 1;
        log?.info?.(
          {
            session_id: row.id,
            adaptive_profile_version: outcome.response.adaptiveProfileVersion,
          },
          "baseline_finalize_reconciled",
        );
        break;
      case "already_finalized":
        stats.alreadyFinalized += 1;
        break;
      case "blocked":
        // Readiness policy honestly refuses — the session stays parked as
        // pending_resolution for the contributors to resolve, not for us.
        stats.blocked += 1;
        break;
      case "consent_required":
        // Guardian consent is not effective: nothing was derived and every
        // response is preserved. An adult records consent; a later sweep
        // (or the client) finalizes the same session.
        stats.parked += 1;
        break;
      case "not_finalizable":
        // It stopped being the learner's unfinished run between the read and
        // the row lock (a newer run superseded it). Nothing to do.
        stats.skipped += 1;
        break;
      default:
        // bank_integrity / grade_unresolvable / failed: logged with stage
        // facts by the finalizer; the session stays retryable.
        stats.failed += 1;
        break;
    }
  }

  if (stats.scanned > 0 || stats.normalized > 0) {
    log?.info?.(
      { run_id: runId, ...stats, grace_minutes: grace },
      "baseline_finalize_reconcile_sweep",
    );
  }
  return stats;
}

/** Backlog probe: runs awaiting finalization past the grace window. */
export async function unfinalizedBaselineBacklog(
  db: any,
  graceMinutes = DEFAULT_GRACE_MINUTES,
): Promise<{ pending: number; oldestUpdatedAt: string | null }> {
  const cutoff = new Date(Date.now() - graceMinutes * 60_000);
  const [agg] = await db
    .select({
      pending: sql<number>`count(*)`,
      oldest: sql<string | null>`min(${adaptiveBaselineSessions.updatedAt})`,
    })
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.status, "awaiting_finalization"),
        isNull(adaptiveBaselineSessions.finalizedAt),
        lt(adaptiveBaselineSessions.updatedAt, cutoff),
      ),
    );
  return { pending: Number(agg?.pending ?? 0), oldestUpdatedAt: agg?.oldest ?? null };
}
