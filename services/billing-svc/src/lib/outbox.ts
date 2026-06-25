/**
 * Durable notification outbox.
 *
 * Mutations that must notify (parent upgrade email, sales lead) write a
 * `billing_outbox_events` row in the same logical unit of work; a worker
 * drains them to comms-svc with at-least-once delivery and idempotency.
 * This decouples the request path from comms availability.
 */

import { and, asc, eq, lte } from "drizzle-orm";
import { billingOutboxEvents } from "@aivo/db";

export interface EnqueueOutboxInput {
  aggregateType: string;
  aggregateId?: string | null;
  eventType: string;
  payload: Record<string, unknown>;
  /** Dedup key so the same logical notification is enqueued at most once. */
  idempotencyKey?: string | null;
}

/** Enqueue an outbox event. Conflict on idempotency key is a no-op. */
export async function enqueueOutbox(db: any, input: EnqueueOutboxInput): Promise<void> {
  await db
    .insert(billingOutboxEvents)
    .values({
      aggregateType: input.aggregateType,
      aggregateId: input.aggregateId ?? null,
      eventType: input.eventType,
      payload: input.payload,
      status: "pending",
      idempotencyKey: input.idempotencyKey ?? null,
    })
    .onConflictDoNothing();
}

export type OutboxSender = (event: {
  id: string;
  aggregateType: string;
  aggregateId: string | null;
  eventType: string;
  payload: Record<string, unknown>;
}) => Promise<void>;

/** Default sender: POST to comms-svc's internal notification route. */
export const commsSender: OutboxSender = async (event) => {
  const url = process.env.COMMS_SVC_URL ?? "http://comms-svc:3010";
  const internalKey =
    process.env.INTERNAL_SERVICE_KEY ??
    (process.env.NODE_ENV === "production" ? "" : "aivo-internal-dev-key");
  const res = await fetch(`${url}/api/comms/internal/billing-notification`, {
    method: "POST",
    headers: {
      "content-type": "application/json",
      ...(internalKey ? { "x-internal-key": internalKey } : {}),
    },
    body: JSON.stringify({
      eventType: event.eventType,
      aggregateType: event.aggregateType,
      aggregateId: event.aggregateId,
      payload: event.payload,
    }),
  });
  if (!res.ok) throw new Error(`comms-svc responded ${res.status}`);
};

/**
 * Drain a batch of pending outbox events. Each success marks `processed_at`;
 * each failure bumps `attempts`, records `last_error`, and backs off. Safe
 * to run repeatedly (a scheduler tick) and across replicas (row-level
 * `FOR UPDATE SKIP LOCKED` would be added for high volume; batch size keeps
 * contention low here).
 */
export async function drainOutboxOnce(
  db: any,
  sender: OutboxSender = commsSender,
  batchSize = 50,
): Promise<{ processed: number; failed: number }> {
  const now = new Date();
  const rows = await db
    .select()
    .from(billingOutboxEvents)
    .where(and(eq(billingOutboxEvents.status, "pending"), lte(billingOutboxEvents.availableAt, now)))
    .orderBy(asc(billingOutboxEvents.availableAt))
    .limit(batchSize);

  let processed = 0;
  let failed = 0;
  for (const row of rows) {
    try {
      await sender({
        id: row.id,
        aggregateType: row.aggregateType,
        aggregateId: row.aggregateId ?? null,
        eventType: row.eventType,
        payload: (row.payload ?? {}) as Record<string, unknown>,
      });
      await db
        .update(billingOutboxEvents)
        .set({ status: "sent", processedAt: new Date(), updatedAt: new Date() })
        .where(eq(billingOutboxEvents.id, row.id));
      processed++;
    } catch (err: any) {
      const attempts = (row.attempts ?? 0) + 1;
      // Exponential backoff capped at ~1h; give up after 8 attempts.
      const backoffMs = Math.min(60 * 60_000, 1000 * 2 ** attempts);
      await db
        .update(billingOutboxEvents)
        .set({
          status: attempts >= 8 ? "failed" : "pending",
          attempts,
          lastError: String(err?.message ?? err).slice(0, 1000),
          availableAt: new Date(Date.now() + backoffMs),
          updatedAt: new Date(),
        })
        .where(eq(billingOutboxEvents.id, row.id));
      failed++;
    }
  }
  return { processed, failed };
}
