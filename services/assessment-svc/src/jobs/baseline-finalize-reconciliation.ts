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
 */
import { adaptiveBaselineSessions, learners } from "@aivo/db";
import { and, asc, eq, isNull, lt, sql } from "drizzle-orm";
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
  failed: number;
  skipped: number;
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

  const rows = await db
    .select()
    .from(adaptiveBaselineSessions)
    .where(
      and(
        eq(adaptiveBaselineSessions.status, "completed"),
        isNull(adaptiveBaselineSessions.finalizedAt),
        lt(adaptiveBaselineSessions.updatedAt, cutoff),
      ),
    )
    .orderBy(asc(adaptiveBaselineSessions.updatedAt))
    .limit(limit);

  const stats: ReconcileStats = {
    scanned: rows.length,
    finalized: 0,
    alreadyFinalized: 0,
    blocked: 0,
    failed: 0,
    skipped: 0,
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
      default:
        // bank_integrity / grade_unresolvable / failed: logged with stage
        // facts by the finalizer; the session stays retryable.
        stats.failed += 1;
        break;
    }
  }

  if (stats.scanned > 0) {
    log?.info?.(
      { run_id: runId, ...stats, grace_minutes: grace },
      "baseline_finalize_reconcile_sweep",
    );
  }
  return stats;
}

/** Backlog probe: completed-but-unfinalized sessions past the grace window. */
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
        eq(adaptiveBaselineSessions.status, "completed"),
        isNull(adaptiveBaselineSessions.finalizedAt),
        lt(adaptiveBaselineSessions.updatedAt, cutoff),
      ),
    );
  return { pending: Number(agg?.pending ?? 0), oldestUpdatedAt: agg?.oldest ?? null };
}
