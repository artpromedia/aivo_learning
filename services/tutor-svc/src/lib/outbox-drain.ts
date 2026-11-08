/**
 * IX04 — tutor-svc's transactional-outbox drain (it had none).
 *
 * tutor-svc's only outbox producer is the completion-only LMS activity event
 * (`homework.session.completed`, audience `integration-svc`,
 * src/lib/lms-activity-event.ts), enqueued in the same transaction as the
 * homework session's completion write. This module delivers those rows:
 *
 *   - `deliverTutorOutboxRow` — the canonical internal service client
 *     (`callInternalService`: x-service-token, x-internal-service,
 *     x-aivo-audience, x-tenant-id — which the intake requires to equal
 *     payload.tenantId — and the row's idempotency key); the body IS the
 *     allowlisted payload. Network error / timeout, 429 and any 5xx → retry
 *     with the outbox's bounded backoff; any other 4xx (e.g. 422
 *     forbidden_field, 400 invalid_event, 401) → dead-letter, visibly. An
 *     unknown audience is a producer bug → dead-letter. Production without
 *     INTEGRATION_SVC_URL fails closed (dead-letter
 *     `unroutable_audience:integration-svc`), never a localhost default;
 *     outside production the default is http://localhost:3068.
 *   - `startTutorOutboxDrain` — job `tutor-outbox-drain`, every 60 s,
 *     `drainAdaptiveOutboxOnce({ sourceService: 'tutor-svc' })` with a
 *     5-minute claim lease + `requeueStaleDeliveries`, so a replica that dies
 *     mid-delivery strands nothing. Fleet safety comes from the drain's own
 *     claim (`FOR UPDATE SKIP LOCKED` — concurrent replicas never deliver the
 *     same row twice) plus an in-process overlap guard. tutor-svc does not
 *     depend on `@aivo/scheduling`, so this is the same plain-timer pattern
 *     as homework-svc's drain; once it does, the timer is a drop-in for
 *     `startSafeCron` (advisory lock + ledger).
 *
 * No model calls.
 */
import {
  drainAdaptiveOutboxOnce,
  requeueStaleDeliveries,
  type DrainStats,
  type OutboxDeliveryResult,
  type OutboxDeliveryRow,
} from "@aivo/db";
import { callInternalService } from "@aivo/security";
import { LMS_EVENTS_AUDIENCE, TUTOR_OUTBOX_SOURCE } from "./lms-activity-event.js";

export const TUTOR_OUTBOX_JOB = "tutor-outbox-drain";
export const TUTOR_OUTBOX_PERIOD_MS = 60_000;
export const TUTOR_OUTBOX_CLAIM_LEASE_MS = 5 * 60_000;
const DEV_INTEGRATION_SVC_URL = "http://localhost:3068";
const DEV_ASSESSMENT_SVC_URL = "http://localhost:3012";
/** B07: PreK first-lesson probe observations (src/lib/prek-probe-observations.ts). */
export const ASSESSMENT_AUDIENCE = "assessment-svc" as const;

type Env = Record<string, string | undefined>;

/** integration-svc base URL, read per delivery; null = production fail-closed. */
export function integrationSvcBaseUrl(env: Env = process.env): string | null {
  const configured = env.INTEGRATION_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return env.NODE_ENV === "production" ? null : DEV_INTEGRATION_SVC_URL;
}

/** assessment-svc base URL, read per delivery; null = production fail-closed. */
export function assessmentSvcBaseUrl(env: Env = process.env): string | null {
  const configured = env.ASSESSMENT_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return env.NODE_ENV === "production" ? null : DEV_ASSESSMENT_SVC_URL;
}

/**
 * Contract §D retry rule: network error / timeout (no status), 429 and every
 * 5xx are transient; every other status is a terminal rejection.
 */
export function isRetryableDeliveryStatus(status: number | null): boolean {
  return status === null || status === 429 || status >= 500;
}

export interface DeliverOptions {
  /** Injection point for tests. */
  fetchImpl?: typeof fetch;
  /** Injection point for tests (callInternalService's in-call retry sleeps). */
  sleep?: (ms: number) => Promise<void>;
}

export async function deliverTutorOutboxRow(
  row: OutboxDeliveryRow,
  options: DeliverOptions = {},
): Promise<OutboxDeliveryResult> {
  if (row.audience !== LMS_EVENTS_AUDIENCE && row.audience !== ASSESSMENT_AUDIENCE) {
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  const baseUrl = row.audience === ASSESSMENT_AUDIENCE ? assessmentSvcBaseUrl() : integrationSvcBaseUrl();
  if (!baseUrl) {
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  if (!row.targetPath) {
    return { ok: false, error: "missing_target_path", retryable: false };
  }
  if (!row.tenantId) {
    // The intake rejects an event whose x-tenant-id is not its tenant.
    return { ok: false, error: "missing_tenant", retryable: false };
  }
  const result = await callInternalService({
    serviceName: TUTOR_OUTBOX_SOURCE,
    audience: row.audience,
    url: `${baseUrl}${row.targetPath}`,
    tenantId: row.tenantId,
    correlationId: row.correlationId ?? undefined,
    causationId: row.causationId ?? undefined,
    idempotencyKey: row.idempotencyKey,
    body: row.payload,
    fetchImpl: options.fetchImpl,
    sleep: options.sleep,
  });
  if (result.ok) return { ok: true };
  // A 2xx the client could not parse is still an accepted event.
  if (result.status !== null && result.status >= 200 && result.status < 300) return { ok: true };
  return { ok: false, error: result.error, retryable: isRetryableDeliveryStatus(result.status) };
}

export type DrainLog = {
  info: (o: object, m?: string) => void;
  warn: (o: object, m?: string) => void;
};

/** One drain pass (also what tests and an e2e sidecar call directly). */
export async function drainTutorOutboxOnce(
  db: any,
  options: {
    log?: DrainLog;
    now?: () => Date;
    deliver?: (row: OutboxDeliveryRow) => Promise<OutboxDeliveryResult>;
  } = {},
): Promise<DrainStats> {
  await requeueStaleDeliveries(db, TUTOR_OUTBOX_SOURCE, { log: options.log, now: options.now });
  return drainAdaptiveOutboxOnce(db, {
    sourceService: TUTOR_OUTBOX_SOURCE,
    claimLeaseMs: TUTOR_OUTBOX_CLAIM_LEASE_MS,
    log: options.log,
    now: options.now,
    deliver: options.deliver ?? ((row) => deliverTutorOutboxRow(row)),
  });
}

/** The periodic drain runs everywhere except under NODE_ENV=test. */
export function tutorOutboxDrainEnabled(env: Env = process.env): boolean {
  return env.NODE_ENV !== "test";
}

/** Start the periodic drain; returns a stop function. */
export function startTutorOutboxDrain(
  db: any,
  log: DrainLog,
  periodMs = TUTOR_OUTBOX_PERIOD_MS,
): () => void {
  let running = false;
  const tick = async () => {
    if (running) return; // never overlap a slow pass with the next tick
    running = true;
    try {
      const stats = await drainTutorOutboxOnce(db, { log });
      if (stats.claimed > 0) log.info({ job: TUTOR_OUTBOX_JOB, ...stats }, "tutor outbox drained");
    } catch (err) {
      log.warn(
        { job: TUTOR_OUTBOX_JOB, err: err instanceof Error ? err.message : String(err) },
        "tutor outbox drain failed",
      );
    } finally {
      running = false;
    }
  };
  const handle = setInterval(() => void tick(), periodMs);
  handle.unref?.();
  return () => clearInterval(handle);
}
