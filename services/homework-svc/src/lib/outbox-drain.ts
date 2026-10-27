/**
 * IX04 — homework-svc's transactional-outbox drain (it had none).
 *
 * homework-svc's only outbox producer is the completion-only LMS activity
 * event (`homework.session.completed`, audience `integration-svc`,
 * src/lib/lms-activity-event.ts), enqueued in the same transaction as the
 * session's completion write. This module delivers those rows:
 *
 *   - `deliverHomeworkOutboxRow` — the canonical internal service client
 *     (`callInternalService`: x-service-token, audience, x-tenant-id — which
 *     the intake requires to equal payload.tenantId — and the row's
 *     idempotency key); the body IS the allowlisted payload. Any 5xx, 408,
 *     429 or network failure → retry with the outbox's bounded backoff; any other 4xx (e.g. 422
 *     forbidden_field) → dead-letter, visibly. An unknown audience is a
 *     producer bug → dead-letter. Production without INTEGRATION_SVC_URL
 *     fails closed (dead-letter as unroutable), never a localhost default.
 *   - `startHomeworkOutboxDrain` — job `homework-outbox-drain`, every 60 s,
 *     `drainAdaptiveOutboxOnce({ sourceService: 'homework-svc' })` with a
 *     5-minute claim lease + `requeueStaleDeliveries`, so a replica that dies
 *     mid-delivery strands nothing. Fleet safety comes from the drain's own
 *     claim (`FOR UPDATE SKIP LOCKED` — concurrent replicas never deliver
 *     the same row twice) plus an in-process overlap guard. homework-svc does
 *     not depend on `@aivo/scheduling` (no lockfile entry); once it does, the
 *     timer below is a drop-in for `startSafeCron` (advisory lock + ledger).
 *
 * No model calls.
 */
import {
  drainAdaptiveOutboxOnce,
  requeueStaleDeliveries,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import { callInternalService } from "@aivo/security";

export const HOMEWORK_OUTBOX_SOURCE = "homework-svc";
export const HOMEWORK_OUTBOX_JOB = "homework-outbox-drain";
const PERIOD_MS = 60_000;
const CLAIM_LEASE_MS = 5 * 60_000;

/** integration-svc base URL, read per delivery; null = production fail-closed. */
export function integrationSvcBaseUrl(): string | null {
  const configured = process.env.INTEGRATION_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3068";
}

export async function deliverHomeworkOutboxRow(row: OutboxDeliveryRow): Promise<OutboxDeliveryResult> {
  if (row.audience !== "integration-svc") {
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  const baseUrl = integrationSvcBaseUrl();
  if (!baseUrl) {
    return { ok: false, error: "unroutable_audience:integration-svc", retryable: false };
  }
  if (!row.targetPath) {
    return { ok: false, error: "missing_target_path", retryable: false };
  }
  const result = await callInternalService({
    serviceName: HOMEWORK_OUTBOX_SOURCE,
    audience: "integration-svc",
    url: `${baseUrl}${row.targetPath}`,
    tenantId: row.tenantId ?? undefined,
    correlationId: row.correlationId ?? undefined,
    causationId: row.causationId ?? undefined,
    idempotencyKey: row.idempotencyKey,
    body: row.payload,
  });
  return result.ok ? { ok: true } : { ok: false, error: result.error, retryable: lmsIntakeRetryable(result) };
}

/**
 * Retry class for a failed delivery to integration-svc's LMS intake. The
 * shared client only flags 429/502/503/504; a gradebook event must also
 * survive an intake 500/501/505… (a DB blip inside the intake) and a 408.
 * Network failure (no status) retries. Every other 4xx (400 invalid_event,
 * 401, 422 forbidden_field) dead-letters, visibly. The outbox's bounded
 * backoff (maxAttempts) caps the retries.
 */
export function lmsIntakeRetryable(result: { status: number | null; retryable: boolean }): boolean {
  if (result.status === null) return true;
  return result.status >= 500 || result.status === 408 || result.status === 429 || result.retryable;
}

type DrainLog = { info: (o: object, m?: string) => void; warn: (o: object, m?: string) => void };

/** One drain pass (also what tests and an e2e sidecar call directly). */
export async function drainHomeworkOutboxOnce(
  db: any,
  options: { log?: DrainLog; deliver?: (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult> } = {},
) {
  await requeueStaleDeliveries(db, HOMEWORK_OUTBOX_SOURCE, { log: options.log });
  return drainAdaptiveOutboxOnce(db, {
    sourceService: HOMEWORK_OUTBOX_SOURCE,
    claimLeaseMs: CLAIM_LEASE_MS,
    log: options.log,
    deliver: options.deliver ?? deliverHomeworkOutboxRow,
  });
}

/** Start the periodic drain; returns a stop function. */
export function startHomeworkOutboxDrain(db: any, log: DrainLog, periodMs = PERIOD_MS): () => void {
  let running = false;
  const tick = async () => {
    if (running) return; // never overlap a slow pass with the next tick
    running = true;
    try {
      const stats = await drainHomeworkOutboxOnce(db, { log });
      if (stats.claimed > 0) log.info({ job: HOMEWORK_OUTBOX_JOB, ...stats }, "homework outbox drained");
    } catch (err) {
      log.warn({ job: HOMEWORK_OUTBOX_JOB, err: err instanceof Error ? err.message : String(err) }, "homework outbox drain failed");
    } finally {
      running = false;
    }
  };
  const handle = setInterval(() => void tick(), periodMs);
  handle.unref?.();
  return () => clearInterval(handle);
}
