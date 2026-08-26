/**
 * Pure queue/batch core for the product-analytics client — alias-free so it
 * runs under `node --experimental-strip-types --test`. Owns exactly the
 * bounded-queue semantics the policy requires:
 *
 *   - queue capacity MAX_QUEUE, DROP-OLDEST on overflow (recent funnel signal
 *     beats stale — and a bounded drop is the backpressure);
 *   - batches of at most MAX_BATCH, FIFO;
 *   - requeue puts undelivered events BACK AT THE FRONT (order preserved)
 *     under the same cap;
 *   - enqueue dedups by idempotency key against the current queue, so a
 *     double-tap cannot double-count even before the server's unique index
 *     sees it.
 */

export interface QueuedEvent {
  name: string;
  at: string;
  idempotencyKey: string;
  props?: Record<string, string | number>;
}

export const MAX_QUEUE = 200;
export const MAX_BATCH = 20;

export interface AnalyticsCore {
  enqueue(e: QueuedEvent): void;
  takeBatch(): QueuedEvent[];
  requeue(events: QueuedEvent[]): void;
  /** Release the idempotency keys of a DELIVERED batch (bounded memory). */
  confirm(events: QueuedEvent[]): void;
  snapshot(): QueuedEvent[];
  size(): number;
}

export function createAnalyticsCore(): AnalyticsCore {
  let queue: QueuedEvent[] = [];
  const keys = new Set<string>();

  const evictOldest = () => {
    while (queue.length > MAX_QUEUE) {
      const dropped = queue.shift();
      if (dropped) keys.delete(dropped.idempotencyKey);
    }
  };

  return {
    enqueue(e) {
      if (keys.has(e.idempotencyKey)) return; // client-side dedup
      queue.push(e);
      keys.add(e.idempotencyKey);
      evictOldest();
    },
    takeBatch() {
      const batch = queue.slice(0, MAX_BATCH);
      queue = queue.slice(batch.length);
      // Keys stay registered while in flight so a concurrent enqueue of the
      // same key cannot re-add it; requeue relies on that too.
      return batch;
    },
    requeue(events) {
      queue = [...events, ...queue];
      evictOldest();
    },
    confirm(events) {
      for (const e of events) keys.delete(e.idempotencyKey);
    },
    snapshot() {
      return [...queue];
    },
    size() {
      return queue.length;
    },
  };
}
