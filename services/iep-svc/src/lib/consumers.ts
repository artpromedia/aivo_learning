/**
 * Durable-consumer dedupe helper — `sped_event_consumers`.
 *
 * A consumer claims `(consumer, event_id)` so a redelivered bus message or a
 * retried internal-ingestion POST becomes a duplicate-key no-op rather than
 * a repeated side effect (a second observation row, a second
 * unlinked-evidence task, …). Callers MUST claim inside the SAME transaction
 * as the event's effects (pass the tx handle) — a claim committed before the
 * effects would permanently consume the event on a failed attempt, turning
 * the producer's redelivery into a false "duplicate". Callers also namespace
 * `eventId` with their tenant/source (e.g.
 * `${tenantId}:${eventType}:${producerKey}`) so one tenant's or stream's key
 * can never consume another's. Used by `src/workers/consumers.ts` for
 * inbound evidence events; available to any future durable consumer this
 * service adds.
 */
import { spedEventConsumers, type Database } from "@aivo/db";

/** Structural slice so both `Database` and a transaction handle qualify. */
export interface ConsumerDbLike {
  insert: (...args: never[]) => unknown;
}

/**
 * Attempt to claim `eventId` for `consumer`. Returns `true` the first time
 * (the caller should process the event); `false` on a duplicate (the caller
 * must skip processing — the claim row already exists).
 */
export async function claimEvent(
  db: ConsumerDbLike | Database,
  consumer: string,
  eventId: string,
): Promise<boolean> {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const dbAny = db as any;
  const rows = await dbAny
    .insert(spedEventConsumers)
    .values({ consumer, eventId })
    .onConflictDoNothing({ target: [spedEventConsumers.consumer, spedEventConsumers.eventId] })
    .returning({ eventId: spedEventConsumers.eventId });
  return rows.length > 0;
}
