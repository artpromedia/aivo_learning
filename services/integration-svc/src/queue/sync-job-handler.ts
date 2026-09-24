/**
 * Sprint 2 — real BullMQ worker handler for SyncJob.
 *
 * Resolves the connection by (tenantId, connectorId), inserts an
 * `integration_sync_logs` row, and runs the provider-specific sync via
 * `runSyncInBackground` (the same code path the HTTP "trigger sync" route
 * uses). On failure, re-enqueues with exponential backoff via `retryRowJob`
 * or dead-letters when the policy's `maxAttempts` is exhausted.
 *
 * No stubs: this is the production handler the worker pool runs.
 */
import { and, eq, sql } from "drizzle-orm";
import { externalCourses, integrationConnections, integrationSyncLogs } from "@aivo/db";
import { runSyncInBackground } from "../routes/connectors.js";
import { isInstructionalJobType, runInstructionalJob } from "../instructional/sync-runner.js";
import {
  retryRowJob,
  DEFAULT_BACKOFF,
  type BackoffPolicy,
  type SyncJob,
  type SyncQueue,
} from "./retry.js";

/**
 * R04: the job's binding (connection, grant generation, targeted course) no
 * longer holds. Retrying can never succeed — the job is dropped without
 * re-enqueue, and its sync log (when present) records why.
 */
export class JobBindingError extends Error {
  constructor(message: string) {
    super(message);
    this.name = "JobBindingError";
  }
}

export interface SyncJobHandlerOptions {
  db: any;
  queue: SyncQueue;
  logger: { info: (msg: any) => void; warn: (msg: any) => void; error: (msg: any) => void };
  /** Override the retry policy (tests). */
  policy?: BackoffPolicy;
}

export function createSyncJobHandler(opts: SyncJobHandlerOptions) {
  const { db, queue, logger } = opts;
  const policy = opts.policy ?? DEFAULT_BACKOFF;

  /** Mark the job's sync log failed with the binding violation, best-effort. */
  async function recordBindingFailure(job: SyncJob, message: string): Promise<void> {
    if (!job.syncLogId) return;
    await db
      .update(integrationSyncLogs)
      .set({
        status: "failed",
        errors: [message],
        details: { queueJob: true, attempt: job.attempt, bindingViolation: true },
        completedAt: new Date(),
      })
      .where(eq(integrationSyncLogs.id, job.syncLogId))
      .catch(() => undefined);
  }

  /**
   * Record a failed (non-binding) attempt on the sync log the caller polls:
   * `pending` with the reason while a retry is scheduled, `failed` once the
   * job is dead-lettered. A thrown attempt used to leave the row at `running`
   * through every retry and, after the dead-letter, forever. When the attempt
   * already wrote its own result (an instructional run that returned
   * `failed`), its errors are kept and only the retry outcome is merged in.
   */
  async function recordAttemptFailure(
    job: SyncJob,
    err: unknown,
    nextDelayMs: number | null,
    keepRecordedErrors: boolean,
  ): Promise<void> {
    if (!job.syncLogId) return;
    const deadLettered = nextDelayMs === null;
    const outcome = deadLettered
      ? { queueJob: true, attempt: job.attempt, deadLettered: true }
      : { queueJob: true, attempt: job.attempt, retryScheduled: true, nextAttempt: job.attempt + 1, nextDelayMs };
    const message = err instanceof Error ? err.message : String(err);
    const code = typeof (err as { code?: unknown })?.code === "string" ? (err as { code: string }).code : undefined;
    await db
      .update(integrationSyncLogs)
      .set({
        status: deadLettered ? "failed" : "pending",
        ...(keepRecordedErrors ? {} : { errors: [{ message, ...(code ? { code } : {}) }] }),
        details: sql`coalesce(${integrationSyncLogs.details}, '{}'::jsonb) || ${JSON.stringify(outcome)}::jsonb`,
        completedAt: deadLettered ? new Date() : null,
      })
      .where(eq(integrationSyncLogs.id, job.syncLogId))
      .catch(() => undefined);
  }

  return async function handle(job: SyncJob): Promise<void> {
    const start = Date.now();
    let resultRecorded = false;
    try {
      let connection: any;
      if (job.connectionId) {
        // R04: the job is bound to the EXACT connection it was authorized
        // against. Load by id and re-verify the relationships; a reconnect
        // (new grant generation) or a re-pointed row refuses the old work.
        const [bound] = await db
          .select()
          .from(integrationConnections)
          .where(eq(integrationConnections.id, job.connectionId))
          .limit(1);
        if (!bound) {
          throw new JobBindingError(`connection ${job.connectionId} no longer exists`);
        }
        if (bound.tenantId !== job.tenantId || bound.connectorId !== job.connectorId) {
          throw new JobBindingError(
            `connection ${job.connectionId} tenant/connector no longer matches the job binding`,
          );
        }
        if (bound.status === "disconnected") {
          throw new JobBindingError(`connection ${job.connectionId} is disconnected`);
        }
        if (job.grantGeneration !== undefined) {
          const currentGeneration = bound.connectedAt
            ? new Date(bound.connectedAt).toISOString()
            : null;
          if (currentGeneration !== job.grantGeneration) {
            throw new JobBindingError(
              `connection ${job.connectionId} was re-authorized after this job was enqueued — stale grant generation`,
            );
          }
        }
        connection = bound;
      } else {
        // B04: every in-repo producer now binds connectionId at enqueue, so
        // an unbound job is pre-deploy in-flight work at most. The
        // compatibility lookup is NOT a permanent path for new work — it is
        // refused unless the operator explicitly opens the migration window
        // (AIVO_ALLOW_UNBOUND_SYNC_JOBS=true) to drain old queues. Refused
        // jobs are quarantined (dropped with a recorded reason), never
        // guessed onto a live connection.
        if (process.env.AIVO_ALLOW_UNBOUND_SYNC_JOBS !== "true") {
          throw new JobBindingError(
            `job carries no connectionId binding (tenantId=${job.tenantId} connectorId=${job.connectorId}) — unbound sync jobs are quarantined; set AIVO_ALLOW_UNBOUND_SYNC_JOBS=true only while draining a pre-binding queue`,
          );
        }
        // Migration window only: resolve by (tenantId, connectorId) over
        // live rows, refusing an ambiguous match rather than picking an
        // arbitrary historical one.
        const rows = await db
          .select()
          .from(integrationConnections)
          .where(
            and(
              eq(integrationConnections.tenantId, job.tenantId),
              eq(integrationConnections.connectorId, job.connectorId),
            ),
          );
        const live = rows.filter((r: any) => r.status !== "disconnected");
        const active = live.filter((r: any) => r.status === "active");
        connection = active.length === 1 ? active[0] : live.length === 1 ? live[0] : undefined;
        if (!connection) {
          if (live.length > 1) {
            throw new JobBindingError(
              `ambiguous connection for tenantId=${job.tenantId} connectorId=${job.connectorId} — job carries no connectionId binding`,
            );
          }
          throw new Error(
            `no integration_connection for tenantId=${job.tenantId} connectorId=${job.connectorId}`,
          );
        }
        logger.warn({
          msg: "sync job executed through the UNBOUND compatibility lookup (migration window)",
          type: job.type,
          tenantId: job.tenantId,
          connectorId: job.connectorId,
          resolvedConnectionId: connection.id,
        });
      }

      // R04: a targeted course row must still belong to the job's connection.
      if (job.externalCourseRowId) {
        const [course] = await db
          .select({ id: externalCourses.id })
          .from(externalCourses)
          .where(
            and(
              eq(externalCourses.id, job.externalCourseRowId),
              eq(externalCourses.connectionId, connection.id),
            ),
          )
          .limit(1);
        if (!course) {
          throw new JobBindingError(
            `course row ${job.externalCourseRowId} does not belong to connection ${connection.id}`,
          );
        }
      }

      // Use the sync-log row the API tier opened at enqueue time (so the
      // caller's polled syncId is the row the worker writes into); open one
      // only when the job carries none (retries of pre-log failures, tests).
      let syncLog: { id: string } | undefined;
      if (job.syncLogId) {
        const updated = await db
          .update(integrationSyncLogs)
          .set({
            status: "running",
            details: {
              queueJob: true,
              attempt: job.attempt,
              ...(job.row ? { row: job.row } : {}),
            },
          })
          .where(eq(integrationSyncLogs.id, job.syncLogId))
          .returning();
        syncLog = updated?.[0];
      }
      if (!syncLog) {
        const inserted = await db
          .insert(integrationSyncLogs)
          .values({
            connectionId: connection.id,
            syncType: job.type,
            status: "running",
            details: {
              queueJob: true,
              attempt: job.attempt,
              ...(job.row ? { row: job.row } : {}),
            },
          })
          .returning();
        syncLog = inserted[0];
      }
      if (!syncLog) {
        throw new Error(`could not open a sync log row for connection ${connection.id}`);
      }

      logger.info({
        msg: "sync job started",
        type: job.type,
        tenantId: job.tenantId,
        connectorId: job.connectorId,
        attempt: job.attempt,
        syncLogId: syncLog.id,
      });

      if (isInstructionalJobType(job.type)) {
        // Classroom Sync domains (ADR 0044): run the instructional job and
        // write its terminal status into the same sync-log row. Roster sync
        // continues through runSyncInBackground untouched.
        const started = Date.now();
        const result = await runInstructionalJob(db, connection, {
          type: job.type,
          externalCourseRowId: job.externalCourseRowId,
        }, { syncLogId: syncLog.id });
        const recordCount = Object.values(result.counts).reduce((a, b) => a + b, 0);
        await db
          .update(integrationSyncLogs)
          .set({
            status: result.status === "skipped" ? "completed" : result.status,
            recordsSynced: recordCount,
            recordsFailed: result.errors.length,
            errors: result.errors,
            details: { queueJob: true, attempt: job.attempt, domain: job.type, counts: result.counts, skipped: result.status === "skipped" },
            completedAt: new Date(),
            durationMs: Date.now() - started,
          })
          .where(eq(integrationSyncLogs.id, syncLog.id));
        if (result.status === "failed") {
          resultRecorded = true;
          throw new Error(result.errors[0]?.message ?? `instructional job ${job.type} failed`);
        }
      } else {
        await runSyncInBackground(db, connection, syncLog.id);
      }

      logger.info({
        msg: "sync job done",
        type: job.type,
        tenantId: job.tenantId,
        connectorId: job.connectorId,
        durationMs: Date.now() - start,
      });
    } catch (err: unknown) {
      const message = err instanceof Error ? err.message : String(err);
      if (err instanceof JobBindingError) {
        // The binding can never become valid again — dropping is the ONLY
        // correct outcome. Retrying would keep probing for a connection this
        // job was never authorized against.
        await recordBindingFailure(job, message);
        logger.error({
          msg: "sync job refused — binding violation",
          type: job.type,
          tenantId: job.tenantId,
          connectorId: job.connectorId,
          connectionId: job.connectionId ?? null,
          attempt: job.attempt,
          error: message,
        });
        return;
      }
      // Exponential-backoff re-enqueue (or dead-letter). BullMQ attempts is pinned
      // to 1 in bullmq-adapter; the retry policy lives here in app code so jitter
      // and dead-lettering are deterministic and unit-testable.
      const delay = await retryRowJob(queue, job, policy).catch(() => null);
      await recordAttemptFailure(job, err, delay, resultRecorded);
      if (delay === null) {
        logger.error({
          msg: "sync job dead-lettered",
          type: job.type,
          tenantId: job.tenantId,
          connectorId: job.connectorId,
          attempt: job.attempt,
          error: message,
        });
      } else {
        logger.warn({
          msg: "sync job retried",
          type: job.type,
          tenantId: job.tenantId,
          connectorId: job.connectorId,
          attempt: job.attempt,
          nextDelayMs: delay,
          error: message,
        });
      }
      // Intentionally do not rethrow: BullMQ would mark the job failed with no
      // further attempts (attempts:1). Our retry contract is "re-enqueue a new
      // copy with attempt+1", which is exactly what retryRowJob just did.
    }
  };
}
