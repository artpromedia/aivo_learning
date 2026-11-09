/**
 * Curriculum source-sync worker — the ONE process loop that executes
 * scheduled and manual sync runs (schedule → claim → execute), riding the
 * fleet-safe @aivo/scheduling trio (advisory-lock leader election + job
 * ledger) exactly like every other periodic job in this repo.
 *
 * The engine itself (@aivo/curriculum-sync) enforces every gate:
 * verification is read LIVE from curriculum_sources at run time, license
 * windows fail closed, and automation terminates at NEEDS_REVIEW drafts.
 * This wrapper only supplies the storage backend, metrics and pacing.
 *
 * Disable with AIVO_CURRICULUM_SYNC_WORKER=off (the rollback lever); the
 * admin APIs (run-now, retry, requeue) enqueue rows either way, and a
 * re-enabled worker drains them.
 */
import {
  NOOP_METRICS,
  claimDueRun,
  executeRun,
  scheduleDueRuns,
  type EngineDeps,
  type RunOutcome,
  type SyncMetrics,
} from "@aivo/curriculum-sync";
import { createCurriculumSyncStorage } from "../lib/curriculum-sync-storage.js";

/** Bounded work per tick so one leader tick never runs unbounded. */
const MAX_RUNS_PER_TICK = 10;

export interface CurriculumSyncTickResult {
  status: "ok" | "partial" | "failed";
  enqueued: number;
  executed: number;
  succeeded: number;
  unchanged: number;
  blocked: number;
  failed: number;
  deadLettered: number;
  errors: string[];
}

/** Simple log-emitting metrics (Prometheus wiring rides ops-alerts /metrics). */
function logMetrics(log: { info: (o: unknown, m?: string) => void }): SyncMetrics {
  return {
    increment(name, labels) {
      log.info({ metric: name, ...labels }, "curriculum-sync metric");
    },
    observe(name, value, labels) {
      log.info({ metric: name, value, ...labels }, "curriculum-sync metric");
    },
  };
}

export function workerEnabled(): boolean {
  return (process.env.AIVO_CURRICULUM_SYNC_WORKER ?? "on").toLowerCase() !== "off";
}

/**
 * One worker tick: enqueue due connectors, then drain up to
 * MAX_RUNS_PER_TICK claimable runs. Returns a JobOutcome-compatible
 * summary for the scheduling ledger.
 */
export async function runCurriculumSyncTick(
  db: unknown,
  rawLog: {
    info: (o: never, m?: never) => void;
    warn: (o: never, m?: never) => void;
  },
): Promise<CurriculumSyncTickResult> {
  // Pino-style loggers overload (obj, msg) and (msg); normalize to the
  // engine's minimal shape.
  const log = {
    info: (o: unknown, m?: string) => (rawLog.info as (o: unknown, m?: string) => void)(o, m),
    warn: (o: unknown, m?: string) => (rawLog.warn as (o: unknown, m?: string) => void)(o, m),
  };
  const deps: EngineDeps = {
    db,
    storage: createCurriculumSyncStorage(),
    metrics: process.env.AIVO_CURRICULUM_SYNC_METRICS_LOG === "on" ? logMetrics(log) : NOOP_METRICS,
    workerId: `identity-svc-${process.pid}`,
    log,
  };
  const result: CurriculumSyncTickResult = {
    status: "ok",
    enqueued: 0,
    executed: 0,
    succeeded: 0,
    unchanged: 0,
    blocked: 0,
    failed: 0,
    deadLettered: 0,
    errors: [],
  };
  try {
    const { enqueued } = await scheduleDueRuns(deps);
    result.enqueued = enqueued;
  } catch (err) {
    result.errors.push(`schedule: ${(err as Error).message}`.slice(0, 300));
  }
  for (let i = 0; i < MAX_RUNS_PER_TICK; i += 1) {
    let outcome: RunOutcome;
    try {
      const claimed = await claimDueRun(deps);
      if (claimed === null) break;
      outcome = await executeRun(deps, claimed);
    } catch (err) {
      result.errors.push(`execute: ${(err as Error).message}`.slice(0, 300));
      result.status = "partial";
      break;
    }
    result.executed += 1;
    if (outcome.status === "succeeded") result.succeeded += 1;
    else if (outcome.status === "unchanged") result.unchanged += 1;
    else if (outcome.status === "blocked") result.blocked += 1;
    else if (outcome.status === "dead_letter") result.deadLettered += 1;
    else result.failed += 1;
  }
  if (result.deadLettered > 0 || result.errors.length > 0) {
    result.status = result.executed > 0 || result.enqueued > 0 ? "partial" : "failed";
  }
  return result;
}
