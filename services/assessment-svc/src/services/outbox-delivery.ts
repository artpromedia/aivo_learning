/**
 * assessment-svc transactional-outbox delivery (ADR 0014 Decision 4).
 *
 * Producers enqueue readiness-relevant events (baseline.readiness_changed /
 * requirements_changed / started / finalized, assessment.canonical_completed)
 * INSIDE the same transaction as the state change, with audience "brain-svc"
 * and targetPath = brain-svc's internal readiness-recheck route — so parked
 * clone jobs re-evaluate the moment contribution/relationship/policy state
 * moves, instead of waiting on the polling cadence.
 *
 * This deliverer is invoked by the fleet-safe drain loop in index.ts
 * (drainAdaptiveOutboxOnce + @aivo/scheduling advisory-lock cron). Delivery
 * is an HTTP POST authenticated with x-service-token; ANY non-2xx response
 * is a RETRYABLE failure — the outbox backoff (bounded exponential, then
 * dead-letter) owns the retry policy. There is no silent-success path.
 */
import type { OutboxDeliveryRow, OutboxDeliveryResult } from "@aivo/db";
import { callInternalService } from "@aivo/security";
import {
  SPINE_SUBJECT_PREFIX,
  durableEventFrame,
  publishDurableEvent,
  type DurableEventConnect,
} from "./durable-events.js";

/**
 * IX04: integration-svc's LMS activity intake base URL, read per delivery.
 * Production fails closed when unset (null → dead-letter); development falls
 * back to the local port.
 */
export function integrationSvcBaseUrl(): string | null {
  const configured = process.env.INTEGRATION_SVC_URL?.trim();
  if (configured) return configured.replace(/\/+$/, "");
  return process.env.NODE_ENV === "production" ? null : "http://localhost:3068";
}

export async function deliverAssessmentOutboxRow(
  row: OutboxDeliveryRow,
  opts: { connect?: DurableEventConnect } = {},
): Promise<OutboxDeliveryResult> {
  // Web event-spine rows (audience "jetstream:aivo.events.<type>", e.g.
  // assessment.baseline.completed from the baseline finalize): the spine's
  // own envelope, published with a persisted JetStream PubAck so the web
  // BFF's durable consumers receive it. No broker, stream or ack → retryable;
  // the outbox backoff owns the retry and nothing is dropped.
  if (row.audience.startsWith(`jetstream:${SPINE_SUBJECT_PREFIX}`)) {
    const subject = row.audience.slice("jetstream:".length);
    try {
      await publishDurableEvent(subject, durableEventFrame(row), row.idempotencyKey, opts.connect);
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    }
  }
  // Bus-only rows (audience "jetstream:<subject>" — the mandatory
  // assessment.item.source_served provenance events, ADR 0014 Decision 5):
  // publish the payload to the realtime bus instead of an HTTP service call.
  // In production getRealtimeBus() throws when NATS is unreachable →
  // retryable, so the transactional-outbox row is retried, never dropped.
  if (row.audience.startsWith("jetstream:")) {
    const subject = row.audience.slice("jetstream:".length);
    if (!subject) {
      return { ok: false, error: "jetstream audience without a subject", retryable: false };
    }
    try {
      const { getRealtimeBus } = await import("../realtime/bus.js");
      const bus = await getRealtimeBus();
      const occurredAt =
        typeof (row.payload as Record<string, unknown> | undefined)?.completedAt === "string"
          ? ((row.payload as Record<string, unknown>).completedAt as string)
          : new Date().toISOString();
      await bus.publish(subject, {
        id: row.id ?? row.idempotencyKey,
        type: row.eventType,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        payload: row.payload,
        idempotencyKey: row.idempotencyKey,
        correlationId: row.correlationId,
        occurredAt,
        at: occurredAt,
      });
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    }
  }
  // comms-svc audience (ADR 0014, design doc 11): parent notifications for
  // readiness transitions. comms authenticates internal calls with
  // x-internal-key (INTERNAL_SERVICE_KEY), unlike brain's x-service-token.
  if (row.audience === "comms-svc") {
    const commsUrl = process.env.COMMS_SVC_URL;
    if (!commsUrl) {
      // Deployment without comms wiring: keep the row pending — it delivers
      // once the URL is configured.
      return { ok: false, error: "comms_svc_url_unset", retryable: true };
    }
    if (!row.targetPath) {
      return { ok: false, error: "missing_target_path", retryable: false };
    }
    const key = process.env.INTERNAL_SERVICE_KEY;
    if (!key) {
      return { ok: false, error: "internal_service_key_unset", retryable: true };
    }
    try {
      const res = await fetch(`${commsUrl}${row.targetPath}`, {
        method: "POST",
        headers: { "content-type": "application/json", "x-internal-key": key },
        body: JSON.stringify({
          eventType: row.eventType,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          idempotencyKey: row.idempotencyKey,
          payload: row.payload,
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `comms_http_${res.status}`, retryable: true };
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    }
  }
  // IX04: LMS activity events (`assessment.completed`) to integration-svc's
  // intake. The canonical internal service client: x-service-token, audience,
  // x-tenant-id (the intake requires it to equal payload.tenantId) and the
  // row's idempotency key; the body IS the allowlisted payload, unwrapped.
  // Any 5xx, 408, 429 or network failure → retry (lmsIntakeRetryable — the
  // shared client alone would dead-letter an intake 500); any other 4xx
  // (e.g. 422 forbidden_field) → dead-letter, visibly. Production without INTEGRATION_SVC_URL fails
  // closed (dead-letter as unroutable), never a localhost default.
  if (row.audience === "integration-svc") {
    const baseUrl = integrationSvcBaseUrl();
    if (!baseUrl) {
      return { ok: false, error: "unroutable_audience:integration-svc", retryable: false };
    }
    if (!row.targetPath) {
      return { ok: false, error: "missing_target_path", retryable: false };
    }
    const result = await callInternalService({
      serviceName: "assessment-svc",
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
  // J4 / D2: baseline placement consent recommendations. Production without
  // RECOMMENDATION_SVC_URL keeps the row pending (retryable) so no placement
  // consent request is dropped.
  if (row.audience === "recommendation-svc") {
    const base = process.env.RECOMMENDATION_SVC_URL?.trim()?.replace(/\/+$/, "");
    if (!base) {
      return { ok: false, error: "recommendation_svc_url_unset", retryable: true };
    }
    if (!row.targetPath) {
      return { ok: false, error: "missing_target_path", retryable: false };
    }
    const result = await callInternalService({
      serviceName: "assessment-svc",
      audience: "recommendation-svc",
      url: `${base}${row.targetPath}`,
      tenantId: row.tenantId ?? undefined,
      correlationId: row.correlationId ?? undefined,
      causationId: row.causationId ?? undefined,
      idempotencyKey: row.idempotencyKey,
      body: {
        eventType: row.eventType,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        idempotencyKey: row.idempotencyKey,
        payload: row.payload,
      },
    });
    if (result.ok) return { ok: true };
    const status = result.status ?? null;
    return {
      ok: false,
      error: result.error,
      retryable: result.retryable || status === null || status >= 500 || status === 408 || status === 429,
    };
  }
  if (row.audience === "iep-svc") {
    const iepBaseUrl = process.env.IEP_SVC_URL?.trim()?.replace(/\/+$/, "");
    if (!iepBaseUrl) {
      return { ok: false, error: "iep_svc_url_unset", retryable: true };
    }
    if (!row.targetPath) {
      return { ok: false, error: "missing_target_path", retryable: false };
    }
    const token = process.env.INTERNAL_SERVICE_TOKEN;
    if (!token) {
      return { ok: false, error: "internal_service_token_unset", retryable: true };
    }
    const occurredAt =
      typeof (row.payload as Record<string, unknown> | undefined)?.completedAt === "string"
        ? ((row.payload as Record<string, unknown>).completedAt as string)
        : undefined;
    try {
      const res = await fetch(`${iepBaseUrl}${row.targetPath}`, {
        method: "POST",
        headers: {
          "content-type": "application/json",
          "x-service-token": token,
          "x-internal-service": "assessment-svc",
          "x-idempotency-key": row.idempotencyKey,
          ...(row.correlationId ? { "x-correlation-id": row.correlationId } : {}),
        },
        body: JSON.stringify({
          eventType: row.eventType,
          tenantId: row.tenantId,
          learnerId: row.learnerId,
          idempotencyKey: row.idempotencyKey,
          ...(occurredAt ? { occurredAt } : {}),
          payload: row.payload,
        }),
      });
      if (!res.ok) {
        return { ok: false, error: `iep_http_${res.status}`, retryable: res.status >= 500 || res.status === 408 || res.status === 429 };
      }
      return { ok: true };
    } catch (err) {
      return {
        ok: false,
        error: err instanceof Error ? err.message : String(err),
        retryable: true,
      };
    }
  }
  if (row.audience !== "brain-svc") {
    // No other audience is produced by this service; an unknown one is a
    // producer bug, not a transient fault — dead-letter it for inspection.
    return { ok: false, error: `unroutable_audience:${row.audience}`, retryable: false };
  }
  const baseUrl = process.env.BRAIN_SVC_URL;
  if (!baseUrl) {
    // Deployment without brain-svc wiring: keep the row pending — it will
    // deliver once the URL is configured (the drain loop itself only starts
    // when BRAIN_SVC_URL is set, so this guards direct/test invocations).
    return { ok: false, error: "brain_svc_url_unset", retryable: true };
  }
  if (!row.targetPath) {
    return { ok: false, error: "missing_target_path", retryable: false };
  }
  const token = process.env.INTERNAL_SERVICE_TOKEN;
  if (!token) {
    return { ok: false, error: "internal_service_token_unset", retryable: true };
  }

  let res: Response;
  try {
    res = await fetch(`${baseUrl}${row.targetPath}`, {
      method: "POST",
      headers: {
        "content-type": "application/json",
        "x-service-token": token,
        "x-internal-service": "assessment-svc",
        "x-idempotency-key": row.idempotencyKey,
        ...(row.correlationId ? { "x-correlation-id": row.correlationId } : {}),
      },
      body: JSON.stringify({
        eventType: row.eventType,
        tenantId: row.tenantId,
        learnerId: row.learnerId,
        idempotencyKey: row.idempotencyKey,
        payload: row.payload,
      }),
    });
  } catch (err) {
    return {
      ok: false,
      error: err instanceof Error ? err.message : String(err),
      retryable: true,
    };
  }
  if (!res.ok) {
    // Non-2xx — INCLUDING 404 while brain-svc's route lands — is a retryable
    // failure: the outbox backoff handles it, nothing is dropped or faked.
    return { ok: false, error: `http_${res.status}`, retryable: true };
  }
  return { ok: true };
}

/**
 * IX04 — retry class for a failed delivery to integration-svc's LMS intake.
 * The shared client only flags 429/502/503/504; a gradebook event must also
 * survive an intake 500/501/505… (a DB blip inside the intake) and a 408.
 * Network failure (no status) retries; every other 4xx dead-letters. The
 * outbox's bounded backoff (maxAttempts) caps the retries.
 */
export function lmsIntakeRetryable(result: { status: number | null; retryable: boolean }): boolean {
  if (result.status === null) return true;
  return result.status >= 500 || result.status === 408 || result.status === 429 || result.retryable;
}
