import { test } from "node:test";
import assert from "node:assert/strict";
import {
  BrainCorrectionOutbox,
  type KeyValueStore,
} from "../lib/brainCorrectionOutbox.ts";

/**
 * Durable offline queue for brain-profile corrections (Virtual Brain Control
 * Center, design AIVO-TR-004). Same honesty bar as the assessment outbox:
 * queued ≠ delivered, replay uses the SAME review-request wire as the online
 * submit, and a poison entry can never wedge the queue.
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

test("durable, idempotent per learner+field, honest flush semantics", async () => {
  const { store } = memStore();
  const outbox = new BrainCorrectionOutbox(store);

  await outbox.enqueue({ learnerId: "l1", fieldPath: "attention.breakStyle", correctedValue: "movement", originalValue: "quiet", note: "he paces" });
  // Re-queueing the same field refreshes the value — one review request per field.
  await outbox.enqueue({ learnerId: "l1", fieldPath: "attention.breakStyle", correctedValue: "movement breaks" });
  await outbox.enqueue({ learnerId: "l1", fieldPath: "tutorPersona", correctedValue: "gentle" });
  await outbox.enqueue({ learnerId: "l2", fieldPath: "supports", correctedValue: "read aloud" });
  assert.equal((await outbox.list()).length, 3);
  const l1 = await outbox.pendingForLearner("l1");
  assert.equal(l1.length, 2);
  assert.equal(l1[0].correctedValue, "movement breaks");
  assert.equal(l1[0].originalValue, "quiet"); // before-value survives the refresh

  // Offline flush: everything survives (durable across app restarts by store).
  const offline = await outbox.flush({
    fetchFn: (async () => { throw new Error("offline"); }) as unknown as typeof fetch,
    apiBase: "https://api.test",
    authHeader: "Bearer t",
  });
  assert.deepEqual(offline, { sent: 0, kept: 3, deadLettered: 0 });

  // Online flush: POSTs the SAME BFF review-request wire the online submit
  // uses, and only a 2xx removes an entry.
  const calls: Array<{ url: string; body: Record<string, unknown>; auth: string | undefined }> = [];
  const okFetch = (async (url: string, init: RequestInit) => {
    calls.push({
      url,
      body: JSON.parse(String(init.body)) as Record<string, unknown>,
      auth: (init.headers as Record<string, string>).Authorization,
    });
    return { status: 200 } as Response;
  }) as unknown as typeof fetch;
  const sent = await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer t" });
  assert.deepEqual(sent, { sent: 3, kept: 0, deadLettered: 0 });
  assert.equal(calls[0].url, "https://api.test/api/bff/family/api/family/learners/l1/brain/corrections");
  assert.deepEqual(calls[0].body, {
    fieldPath: "attention.breakStyle",
    correctedValue: "movement breaks",
    originalValue: "quiet",
    note: "he paces",
  });
  assert.equal(calls[0].auth, "Bearer t");
  assert.deepEqual(await outbox.pendingForLearner("l1"), []);

  // Permanent 4xx dead-letters after maxAttempts instead of wedging the queue.
  await outbox.enqueue({ learnerId: "l3", fieldPath: "modalities", correctedValue: "visual" });
  const forbidden = (async () => ({ status: 403 }) as Response) as unknown as typeof fetch;
  const first = await outbox.flush({ fetchFn: forbidden, apiBase: "https://api.test", maxAttempts: 2 });
  assert.deepEqual(first, { sent: 0, kept: 1, deadLettered: 0 });
  const second = await outbox.flush({ fetchFn: forbidden, apiBase: "https://api.test", maxAttempts: 2 });
  assert.deepEqual(second, { sent: 0, kept: 0, deadLettered: 1 });
  assert.equal((await outbox.deadLetters())[0].fieldPath, "modalities");
});

test("a transient failure stops the drain in order; 429 stays queued forever", async () => {
  const { store } = memStore();
  const outbox = new BrainCorrectionOutbox(store);
  await outbox.enqueue({ learnerId: "l1", fieldPath: "supports", correctedValue: "a" });
  await outbox.enqueue({ learnerId: "l1", fieldPath: "motivators", correctedValue: "b" });

  // 429 is transient: kept, drain stopped, nothing dead-lettered.
  const limited = (async () => ({ status: 429 }) as Response) as unknown as typeof fetch;
  const res = await outbox.flush({ fetchFn: limited, apiBase: "https://api.test", maxAttempts: 1 });
  assert.deepEqual(res, { sent: 0, kept: 2, deadLettered: 0 });
  // Order preserved for the next flush.
  const remaining = await outbox.list();
  assert.deepEqual(remaining.map((q) => q.fieldPath), ["supports", "motivators"]);
});

test("corrupt offline state degrades to an empty queue — never a crash", async () => {
  const { store, bag } = memStore();
  bag.set("@aivo/brain-correction-outbox", "{not json");
  const outbox = new BrainCorrectionOutbox(store);
  assert.deepEqual(await outbox.list(), []);
  const entry = await outbox.enqueue({ learnerId: "l1", fieldPath: "supports", correctedValue: "x" });
  assert.equal(entry.attempts, 0);
  assert.equal((await outbox.list()).length, 1);
  await outbox.clear();
  assert.deepEqual(await outbox.list(), []);
});

test("P04: owner-scoped — only the signed-in account's corrections are shown and sent; sign-out keeps them and drops only undeliverable ones", async () => {
  const { store } = memStore();
  let account: string | null = "parent-a";
  const outbox = new BrainCorrectionOutbox(store, undefined, undefined, { accountScope: () => account });

  const auths: string[] = [];
  const okFetch = (async (_url: string, init: RequestInit) => {
    auths.push((init.headers as Record<string, string>).Authorization);
    return { status: 201 } as Response;
  }) as unknown as typeof fetch;
  const refused = (async () => ({ status: 403 }) as Response) as unknown as typeof fetch;

  // A permanently refused correction of this account becomes a dead letter.
  await outbox.enqueue({ learnerId: "kid", fieldPath: "tutorPersona", correctedValue: "gentle" });
  await outbox.flush({ fetchFn: refused, apiBase: "https://api.test", authHeader: "Bearer a", maxAttempts: 1 });
  assert.equal((await outbox.deadLetters()).length, 1);
  assert.equal((await outbox.deadLetters())[0].accountId, "parent-a");
  // An undelivered one (offline) stays queued, stamped with its owner.
  await outbox.enqueue({ learnerId: "kid", fieldPath: "supports", correctedValue: "read aloud" });
  assert.equal((await outbox.list())[0].accountId, "parent-a");

  // Signed out: an entry queued with no owner can never replay.
  account = null;
  await outbox.enqueue({ learnerId: "kid", fieldPath: "motivators", correctedValue: "stickers" });
  assert.deepEqual(await outbox.pendingForLearner("kid"), [], "nothing is shown while signed out");
  assert.equal(await outbox.purgeForSignOut("parent-a"), 1, "the signing-out account keeps its undelivered correction");
  assert.deepEqual((await outbox.list()).map((q) => [q.fieldPath, q.accountId]), [["supports", "parent-a"]]);
  assert.deepEqual(await outbox.deadLetters(), [], "its dead letters (never re-sent) are dropped");

  // Another account neither sees nor sends it.
  account = "parent-b";
  assert.deepEqual(await outbox.pendingForLearner("kid"), []);
  assert.deepEqual(
    await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer b" }),
    { sent: 0, kept: 1, deadLettered: 0 },
  );
  // An explicit accountId on the flush (the sign-out teardown's captured owner) wins over the scope.
  assert.deepEqual(
    await outbox.flush({ fetchFn: okFetch, apiBase: "https://api.test", authHeader: "Bearer a", accountId: "parent-a" }),
    { sent: 1, kept: 0, deadLettered: 0 },
  );
  assert.deepEqual(auths, ["Bearer a"]);
});
