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
import { and, asc, eq } from "drizzle-orm";
import {
  adaptiveEventOutbox,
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
/** learning-svc's `PORT` default. */
const DEV_LEARNING_SVC_URL = "http://localhost:3005";
/** B07: PreK first-lesson probe observations (src/lib/prek-probe-observations.ts). */
export const ASSESSMENT_AUDIENCE = "assessment-svc" as const;
/** K3: kindergarten summative answers → learning-svc's rubric review intake (src/lib/k-summative-intake.ts). */
export const LEARNING_AUDIENCE = "learning-svc" as const;

type Env = Record<string, string | undefined>;

/** learning-svc base URL, read per delivery; null = production fail-closed. */
export function learningSvcBaseUrl(env: Env = process.env): string | null {
  const configured = env.LEARNING_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return env.NODE_ENV === "production" ? null : DEV_LEARNING_SVC_URL;
}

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
  if (row.audience !== LMS_EVENTS_AUDIENCE && row.audience !== ASSESSMENT_AUDIENCE && row.audience !== LEARNING_AUDIENCE) {
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  const baseUrl =
    row.audience === ASSESSMENT_AUDIENCE
      ? assessmentSvcBaseUrl()
      : row.audience === LEARNING_AUDIENCE
        ? learningSvcBaseUrl()
        : integrationSvcBaseUrl();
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

/* ---------------------- delivery freshness (K2 receipt) ---------------------- */

export type TutorOutboxDeliveryState = "none" | "pending" | "retrying" | "dead_letter" | "delivered";

export interface TutorOutboxDeliveryRowFreshness {
  key: string;
  eventType: string;
  audience: string;
  /** adaptive_event_outbox.status: pending | delivering | failed | delivered | dead_letter */
  status: string;
  attempts: number;
  maxAttempts: number;
  deliveredAt: string | null;
  nextAttemptAt: string | null;
  /** Closed error class of the last failure (http_<status>, network, unroutable, …), never a body. */
  lastErrorClass: string | null;
}

export interface TutorOutboxDeliveryFreshness {
  state: TutorOutboxDeliveryState;
  rows: number;
  delivered: number;
  pending: number;
  retrying: number;
  deadLetter: number;
  outbox: TutorOutboxDeliveryRowFreshness[];
}

function errorClassOf(lastError: unknown): string | null {
  if (typeof lastError !== "string" || lastError.length === 0) return null;
  const http = lastError.match(/^(?:comms_)?http_(\d{3})/);
  if (http) return `http_${http[1]}`;
  if (lastError.startsWith("unroutable_audience")) return "unroutable";
  if (/_unset$/.test(lastError)) return "misconfigured";
  if (/fetch failed|ECONN|ENOTFOUND|abort|timeout/i.test(lastError)) return "network";
  return "other";
}

/**
 * Every tutor-svc outbox row a session produced (aggregate_id = the
 * session) with its delivery status — the same shape as learning-svc's
 * `outboxDeliveryFreshness`. `none` means nothing was enqueued (the K
 * completion screen shows that as saved). Counts and closed codes only.
 */
export async function tutorOutboxDeliveryFreshness(db: any, sessionId: string): Promise<TutorOutboxDeliveryFreshness> {
  const rows = (await db
    .select({
      idempotencyKey: adaptiveEventOutbox.idempotencyKey,
      eventType: adaptiveEventOutbox.eventType,
      audience: adaptiveEventOutbox.audience,
      status: adaptiveEventOutbox.status,
      attempts: adaptiveEventOutbox.attempts,
      maxAttempts: adaptiveEventOutbox.maxAttempts,
      deliveredAt: adaptiveEventOutbox.deliveredAt,
      nextAttemptAt: adaptiveEventOutbox.nextAttemptAt,
      lastError: adaptiveEventOutbox.lastError,
    })
    .from(adaptiveEventOutbox)
    .where(and(eq(adaptiveEventOutbox.sourceService, TUTOR_OUTBOX_SOURCE), eq(adaptiveEventOutbox.aggregateId, sessionId)))
    .orderBy(asc(adaptiveEventOutbox.createdAt), asc(adaptiveEventOutbox.idempotencyKey))) as Array<Record<string, unknown>>;
  const outbox: TutorOutboxDeliveryRowFreshness[] = rows.map((r) => ({
    key: String(r.idempotencyKey),
    eventType: String(r.eventType),
    audience: String(r.audience),
    status: String(r.status),
    attempts: Number(r.attempts ?? 0),
    maxAttempts: Number(r.maxAttempts ?? 0),
    deliveredAt: r.deliveredAt ? new Date(r.deliveredAt as string | Date).toISOString() : null,
    nextAttemptAt: r.nextAttemptAt ? new Date(r.nextAttemptAt as string | Date).toISOString() : null,
    lastErrorClass: errorClassOf(r.lastError),
  }));
  const delivered = outbox.filter((r) => r.status === "delivered").length;
  const retrying = outbox.filter((r) => r.status === "failed").length;
  const deadLetter = outbox.filter((r) => r.status === "dead_letter").length;
  const pending = outbox.filter((r) => r.status === "pending" || r.status === "delivering").length;
  const state: TutorOutboxDeliveryState =
    outbox.length === 0 ? "none" : deadLetter > 0 ? "dead_letter" : retrying > 0 ? "retrying" : pending > 0 ? "pending" : "delivered";
  return { state, rows: outbox.length, delivered, pending, retrying, deadLetter, outbox };
}
