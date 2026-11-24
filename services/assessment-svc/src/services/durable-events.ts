/**
 * Durable publish of assessment-svc outbox rows onto the web EVENT SPINE.
 *
 * assessment-svc copy of services/learning-svc/src/services/durable-events.ts
 * (each service owns its own broker runtime, as with realtime/bus.ts). Used
 * for outbox rows whose audience is `jetstream:aivo.events.<type>`, the spine
 * subject (`subjectFor(type)` from @aivo/events) that the web BFF's
 * AIVO_EVENTS stream captures and bridges into its durable consumers.
 *
 * Two things differ from the realtime bus the other `jetstream:` rows use:
 *
 *   - the frame is the spine's own envelope (`id`, `type`, `tenantId`,
 *     `subjectId`, `source`, `payload`, `occurredAt`), what the web
 *     transport's decodeEvent and the durable consumers read. Its `id` is the
 *     outbox row id, stable across every redelivery of the row, so the web's
 *     (consumer, event id) claim runs each consumer's effect once;
 *   - the publish needs a persisted JetStream PubAck, with the row's
 *     idempotency key as the broker msgID (duplicate window de-dupe). A
 *     missing NATS_URL, a missing stream or a lost ack fails the delivery, so
 *     the outbox retries it (bounded backoff, then dead-letter); a core-NATS
 *     fan-out with no subscriber would silently drop the event.
 */
import { connect, StringCodec } from "nats";
import type { OutboxDeliveryRow } from "@aivo/db";

/** The `nats` connect function, injectable so the contract is testable without a broker. */
export type DurableEventConnect = typeof connect;

/** Spine subjects (captured by the web's AIVO_EVENTS stream). */
export const SPINE_SUBJECT_PREFIX = "aivo.events.";

export const DURABLE_EVENT_SOURCE = "assessment-svc" as const;

export interface DurableEventFrame {
  /** Outbox row id: the consumer-side idempotency anchor. */
  id: string;
  type: string;
  tenantId: string | null;
  learnerId: string | null;
  /** The learner in the spine's vocabulary; "" when the row names none. */
  subjectId: string;
  source: typeof DURABLE_EVENT_SOURCE;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  correlationId: string | null;
  /** RFC3339 publish time; `at` is the alias the other frames carry. */
  occurredAt: string;
  at: string;
}

/** Build the spine frame for an outbox row. Pure; `now` is injectable. */
export function durableEventFrame(
  row: Pick<OutboxDeliveryRow, "id" | "tenantId" | "learnerId" | "eventType" | "payload" | "idempotencyKey" | "correlationId">,
  now: Date = new Date(),
): DurableEventFrame {
  const at = now.toISOString();
  return {
    id: row.id,
    type: row.eventType,
    tenantId: row.tenantId,
    learnerId: row.learnerId,
    subjectId: row.learnerId ?? "",
    source: DURABLE_EVENT_SOURCE,
    payload: row.payload,
    idempotencyKey: row.idempotencyKey,
    correlationId: row.correlationId,
    occurredAt: at,
    at,
  };
}

/** Publish with a JetStream PubAck; any failure rejects (the outbox retries). */
export async function publishDurableEvent(
  subject: string,
  frame: unknown,
  idempotencyKey: string,
  connectFn: DurableEventConnect = connect,
): Promise<void> {
  const servers = process.env.NATS_URL?.trim();
  if (!servers) throw new Error("durable_event_broker_unconfigured");
  if (!subject || /[\s*>]/.test(subject) || !idempotencyKey) throw new Error("durable_event_identity_invalid");
  const nc = await connectFn({ servers, timeout: 5000, reconnect: false });
  try {
    const ack = await nc
      .jetstream({ timeout: 5000 })
      .publish(subject, StringCodec().encode(JSON.stringify(frame)), { msgID: idempotencyKey });
    if (!ack.stream || !Number.isSafeInteger(ack.seq) || ack.seq < 1) throw new Error("durable_event_ack_invalid");
  } finally {
    await nc.close();
  }
}
