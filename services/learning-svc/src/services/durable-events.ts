import { connect, StringCodec } from "nats";

/** Mandatory outbox events use a JetStream PubAck, never realtime fan-out.
 * Stream provisioning/replication/retention belongs to the deployment plan.
 * A missing stream, missing URL or lost ack fails the outbox delivery.
 */
export async function publishDurableEvent(
  subject: string,
  payload: unknown,
  idempotencyKey: string,
  connectFn: typeof connect = connect,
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
