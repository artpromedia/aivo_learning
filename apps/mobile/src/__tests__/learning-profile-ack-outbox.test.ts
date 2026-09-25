import { test } from "node:test";
import assert from "node:assert/strict";
import { LearningProfileAckOutbox, type KeyValueStore } from "../lib/learningProfileAckOutbox.ts";

/**
 * Durable offline queue for guardian learning-profile acknowledgements (D01):
 * pinned to learner+revision, honest replay — 409 (superseded) / 403
 * (seat_denied) dead-letter immediately, 2xx removes, transient keeps.
 */
function memStore(): { store: KeyValueStore; bag: Map<string, string> } {
  const bag = new Map<string, string>();
  const store: KeyValueStore = {
    async getItem(k) { return bag.has(k) ? (bag.get(k) as string) : null; },
    async setItem(k, v) { bag.set(k, v); },
    async removeItem(k) { bag.delete(k); },
  };
  return { store, bag };
}

const statusFetch = (status: number): typeof fetch =>
  (async () => ({ status }) as Response) as unknown as typeof fetch;

test("idempotent per learner+revision; a re-queue refreshes the decision", async () => {
  const { store } = memStore();
  const ob = new LearningProfileAckOutbox(store);
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "approved" });
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "changes_requested", note: "too low" });
  const pending = await ob.pendingForLearner("l1");
  assert.equal(pending.length, 1);
  assert.equal(pending[0].decision, "changes_requested");
  assert.equal(pending[0].note, "too low");
  // A different revision is a distinct entry (the ack pins to one revision).
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-2", profileVersion: 4, decision: "approved" });
  assert.equal((await ob.pendingForLearner("l1")).length, 2);
});

test("a 2xx removes the entry", async () => {
  const { store } = memStore();
  const ob = new LearningProfileAckOutbox(store);
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "approved" });
  const res = await ob.flush({ fetchFn: statusFetch(200), apiBase: "https://api.test", authHeader: "Bearer t" });
  assert.deepEqual([res.sent, res.kept, res.deadLettered], [1, 0, 0]);
  assert.equal((await ob.list()).length, 0);
});

test("a 409 dead-letters immediately as superseded (no retry, never a success)", async () => {
  const { store } = memStore();
  const ob = new LearningProfileAckOutbox(store);
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "approved" });
  const res = await ob.flush({ fetchFn: statusFetch(409), apiBase: "https://api.test", now: () => 99 });
  assert.deepEqual([res.sent, res.kept, res.deadLettered], [0, 0, 1]);
  const dl = await ob.deadLettersForLearner("l1");
  assert.equal(dl[0].reason, "superseded");
  assert.equal((await ob.list()).length, 0);
});

test("a 403 dead-letters immediately as seat_denied", async () => {
  const { store } = memStore();
  const ob = new LearningProfileAckOutbox(store);
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "approved" });
  const res = await ob.flush({ fetchFn: statusFetch(403), apiBase: "https://api.test" });
  assert.equal(res.deadLettered, 1);
  assert.equal((await ob.deadLettersForLearner("l1"))[0].reason, "seat_denied");
});

test("offline / 5xx keeps the entry and stops draining", async () => {
  const { store } = memStore();
  const ob = new LearningProfileAckOutbox(store);
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "approved" });
  const offline = await ob.flush({ fetchFn: (async () => { throw new Error("offline"); }) as unknown as typeof fetch, apiBase: "https://api.test" });
  assert.deepEqual([offline.sent, offline.kept, offline.deadLettered], [0, 1, 0]);
  const server = await ob.flush({ fetchFn: statusFetch(503), apiBase: "https://api.test" });
  assert.equal(server.kept, 1);
  assert.equal((await ob.list())[0].attempts, 2);
});

test("owner-scoped: purgeForSignOut keeps undelivered entries, drops the account's dead letters", async () => {
  const { store } = memStore();
  let acct: string | null = "a1";
  const ob = new LearningProfileAckOutbox(store, undefined, undefined, { accountScope: () => acct });
  await ob.enqueue({ learnerId: "l1", revisionId: "rev-1", profileVersion: 3, decision: "approved" });
  const kept = await ob.purgeForSignOut("a1");
  assert.equal(kept, 1); // "will sync" is a promise — the entry survives sign-out
  // Signed out, a1's entry is not visible; back as a1, it is.
  acct = null;
  assert.equal((await ob.pendingForLearner("l1")).length, 0);
  acct = "a1";
  assert.equal((await ob.pendingForLearner("l1")).length, 1);
});
