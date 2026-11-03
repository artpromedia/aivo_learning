import { connect, StringCodec } from "nats";

/** The `nats` connect function — injectable so the publish contract is testable without a broker. */
export type DurableEventConnect = typeof connect;

/** The outbox row fields a durable frame is built from (packages/db OutboxDeliveryRow slice). */
export interface DurableEventSource {
  id: string;
  tenantId: string | null;
  learnerId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  idempotencyKey: string;
  correlationId: string | null;
}

/**
 * The wire frame every learning-svc `jetstream:<subject>` outbox row is
 * published as.
 *
 * It is the web event spine's OWN envelope — what apps/web/src/server/events/
 * transport.ts `decodeEvent` and durable.ts `fromEnvelope` read: `id`, `type`,
 * `tenantId`, `subjectId`, `source`, `payload`, `occurredAt` — so a row
 * published on the spine subject of its type (`subjectFor(type)` from
 * @aivo/events = `aivo.events.<type>`, captured by the web's AIVO_EVENTS
 * stream) reaches the web BFF's durable consumers unchanged, which claim it
 * on `id`. That id is the outbox ROW id: stable across every redelivery of
 * the row (the row itself is unique on its idempotency key), so the web's
 * (consumer, event id) claim makes the effect happen once. The remaining
 * fields are what learning-svc's own consumers already read (`learnerId`,
 * `idempotencyKey`, `correlationId`, `at`); nothing is removed.
 */
export interface DurableEventFrame {
  /** Outbox row id — the consumer-side idempotency anchor. */
  id: string;
  type: string;
  tenantId: string | null;
  learnerId: string | null;
  /** The learner in the web spine's vocabulary (learner-scoped events); "" when the row names none. */
  subjectId: string;
  source: "learning-svc";
  payload: Record<string, unknown>;
  idempotencyKey: string;
  correlationId: string | null;
  /** RFC3339 publish time; `at` is the pre-existing alias of the same instant. */
  occurredAt: string;
  at: string;
}

export const DURABLE_EVENT_SOURCE = "learning-svc" as const;

/** Build the frame for an outbox row. Pure; `now` is injectable for tests. */
export function durableEventFrame(row: DurableEventSource, now: Date = new Date()): DurableEventFrame {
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

/** Mandatory outbox events use a JetStream PubAck, never realtime fan-out.
 * Stream provisioning/replication/retention belongs to the deployment plan.
 * A missing stream, missing URL or lost ack fails the outbox delivery.
 */
export async function publishDurableEvent(
  subject: string,
  payload: unknown,
  idempotencyKey: string,
  connectFn: DurableEventConnect = connect,
): Promise<void> {
  const servers = process.env.NATS_URL?.trim();
  if (!servers) throw new Error("durable_event_broker_unconfigured");
  if (!subject || /[\s*>]/.test(subject) || !idempotencyKey) throw new Error("durable_event_identity_invalid");
  const nc = await connectFn({ servers, timeout: 5000, reconnect: false });
  try {
    const ack = await nc.jetstream({ timeout: 5000 }).publish(subject, StringCodec().encode(JSON.stringify(payload)), { msgID: idempotencyKey });
    if (!ack.stream || !Number.isSafeInteger(ack.seq) || ack.seq < 1) throw new Error("durable_event_ack_invalid");
  } finally {
    await nc.close();
  }
}
