/**
 * Product-analytics client core — the bounded-queue semantics the privacy
 * policy depends on: hard capacity with drop-OLDEST, FIFO batching, requeue
 * at the front, client-side dedup, and confirm releasing delivered keys.
 * Pure module, node runner.
 */
import { strict as assert } from "node:assert";
import test from "node:test";
import {
  createAnalyticsCore,
  MAX_BATCH,
  MAX_QUEUE,
  type QueuedEvent,
} from "../analytics/productAnalyticsCore.ts";

function ev(i: number): QueuedEvent {
  return { name: "app_opened", at: new Date(1756200000000 + i).toISOString(), idempotencyKey: `k${i}` };
}

test("queue is hard-capped with drop-OLDEST backpressure", () => {
  const core = createAnalyticsCore();
  for (let i = 0; i < MAX_QUEUE + 50; i++) core.enqueue(ev(i));
  assert.equal(core.size(), MAX_QUEUE);
  // The oldest 50 were dropped; the newest survive.
  const snapshot = core.snapshot();
  assert.equal(snapshot[0].idempotencyKey, "k50");
  assert.equal(snapshot[snapshot.length - 1].idempotencyKey, `k${MAX_QUEUE + 49}`);
});

test("batches are FIFO and capped at MAX_BATCH", () => {
  const core = createAnalyticsCore();
  for (let i = 0; i < MAX_BATCH + 5; i++) core.enqueue(ev(i));
  const batch = core.takeBatch();
  assert.equal(batch.length, MAX_BATCH);
  assert.equal(batch[0].idempotencyKey, "k0");
  assert.equal(core.size(), 5);
});

test("requeue restores order at the FRONT (a failed flush loses nothing, duplicates nothing)", () => {
  const core = createAnalyticsCore();
  for (let i = 0; i < 5; i++) core.enqueue(ev(i));
  const batch = core.takeBatch();
  core.requeue(batch);
  assert.deepEqual(core.snapshot().map((e) => e.idempotencyKey), ["k0", "k1", "k2", "k3", "k4"]);
});

test("enqueue dedups by idempotency key — including against an in-flight batch", () => {
  const core = createAnalyticsCore();
  core.enqueue(ev(1));
  core.enqueue(ev(1)); // double-tap
  assert.equal(core.size(), 1);
  const batch = core.takeBatch();
  core.enqueue(ev(1)); // arrives again while the batch is in flight
  assert.equal(core.size(), 0);
  core.requeue(batch);
  assert.equal(core.size(), 1);
});

test("confirm releases delivered keys so memory stays bounded (a NEW event with a fresh key still lands)", () => {
  const core = createAnalyticsCore();
  core.enqueue(ev(1));
  const batch = core.takeBatch();
  core.confirm(batch);
  // The same key could theoretically be reused post-delivery (client keys are
  // random per emission; server dedup is the durable guarantee) — the core
  // accepts it rather than growing its key set forever.
  core.enqueue(ev(1));
  assert.equal(core.size(), 1);
});
