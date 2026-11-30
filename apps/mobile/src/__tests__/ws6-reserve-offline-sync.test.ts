import assert from "node:assert/strict";
import test from "node:test";
import {
  DEFAULT_RESERVE_TTL_MS,
  MOBILE_RESERVE_MIN_LESSONS,
  MOBILE_RESERVE_TARGET_LESSONS,
  ReserveOfflineSyncManager,
  _reserveStorageKeys,
  createInMemoryReserveStore,
  hasPassingGateReceipts,
  purgeLearnerReserveOfflineData,
  type OfflineReserveEnvelope,
} from "../lib/reserveOfflineSync.ts";

function makeEnvelope(overrides: Partial<OfflineReserveEnvelope> = {}): OfflineReserveEnvelope {
  const now = Date.parse("2026-11-27T12:00:00Z");
  const idx = overrides.envelopeId ?? "env-1";
  return {
    envelopeId: idx,
    reserveItemId: `rsv-${idx}`,
    tenantId: "11111111-1111-4111-8111-111111111111",
    learnerId: "learner-maya",
    tutorSlug: "nova",
    subject: "Mathematics",
    objectiveId: "MATH.7.RP.A.1",
    deliveryLevel: "4",
    gradeTarget: "7",
    learnerContextDigest: "sha256:iep-maya-v1",
    title: `Personalized Ratios Lesson (${idx})`,
    steps: [
      { id: "welcome", kind: "welcome", text: "Let's explore unit rates together!" },
      { id: "practice-1", kind: "practice", prompt: "What is 12 miles in 3 hours?" },
      { id: "reflect", kind: "reflect", prompt: "How did you solve it?" },
    ],
    accommodationsApplied: ["read_aloud", "extended_time", "reduced_choices"],
    gateReceipts: {
      readability: { passed: true },
      grounding: { passed: true },
      safety: { passed: true },
      accommodations: { passed: true },
      allPassed: true,
      issuedAt: new Date(now).toISOString(),
    },
    createdAt: new Date(now).toISOString(),
    expiresAt: new Date(now + DEFAULT_RESERVE_TTL_MS).toISOString(),
    ...overrides,
  };
}

test("cold restore peeks without consuming, then rotates past consumed items even after a refresh", async () => {
  const nowMs = Date.parse("2026-11-27T12:00:00Z");
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const scope = { accountId: "acct-maya", learnerId: "learner-maya", tenantId: makeEnvelope().tenantId, nowMs };
  const first = makeEnvelope({ envelopeId: "lesson-1" });
  const second = makeEnvelope({ envelopeId: "lesson-2" });
  const third = makeEnvelope({ envelopeId: "lesson-3" });
  const fetchReserve = async () => [first, second, third];
  await new ReserveOfflineSyncManager({ keyStore, dataStore }).syncAfterSession({ ...scope, fetchReserve });

  const restored = new ReserveOfflineSyncManager({ keyStore, dataStore });
  const preview = await restored.openNextOfflineEnvelope({ ...scope, markConsumed: false });
  assert.ok(preview.ok);
  assert.equal(preview.envelope.envelopeId, first.envelopeId);
  assert.equal(preview.remainingCount, 3);
  assert.equal((await restored.openNextOfflineEnvelope({ ...scope, tenantId: "another-tenant" })).ok, false);
  assert.equal((await restored.openNextOfflineEnvelope({ ...scope, learnerId: "another-learner" })).ok, false);
  assert.equal((await restored.openNextOfflineEnvelope({ ...scope, accountId: "another-account" })).ok, false);

  const opened = await restored.openNextOfflineEnvelope({ ...scope, envelopeId: first.envelopeId });
  assert.ok(opened.ok);
  assert.equal(opened.remainingCount, 2);
  await restored.syncAfterSession({ ...scope, fetchReserve: async () => [second, third] });
  await restored.syncAfterSession({ ...scope, fetchReserve });

  const reopened = new ReserveOfflineSyncManager({ keyStore, dataStore });
  assert.equal((await reopened.openNextOfflineEnvelope({ ...scope, envelopeId: first.envelopeId })).ok, false);
  const next = await reopened.openNextOfflineEnvelope(scope);
  assert.ok(next.ok);
  assert.equal(next.envelope.envelopeId, second.envelopeId);
  assert.equal(next.remainingCount, 1);
});

test("mobile reserve sync downloads 3 envelopes, encrypts at rest with per-learner key, and serves all 3 offline with queued responses", async () => {
  const nowMs = Date.parse("2026-11-27T12:00:00Z");
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });

  const threeLessons = [
    makeEnvelope({ envelopeId: "lesson-1", title: "Secret Personalized Lesson One" }),
    makeEnvelope({ envelopeId: "lesson-2", title: "Secret Personalized Lesson Two" }),
    makeEnvelope({ envelopeId: "lesson-3", title: "Secret Personalized Lesson Three" }),
  ];

  assert.equal(MOBILE_RESERVE_TARGET_LESSONS, 3);
  assert.equal(MOBILE_RESERVE_MIN_LESSONS, 2);

  const sync = await manager.syncAfterSession({
    accountId: "acct-parent-1",
    learnerId: "learner-maya",
    tutorSlug: "nova",
    expectedContextDigest: "sha256:iep-maya-v1",
    nowMs,
    fetchReserve: async ({ limit }) => {
      assert.equal(limit, 3);
      return threeLessons;
    },
  });

  assert.equal(sync.syncedCount, 3);
  assert.equal(sync.validCount, 3);
  assert.equal(sync.belowMinimum, false);
  assert.equal(sync.rejectedExpired, 0);
  assert.equal(sync.rejectedMissingReceipts, 0);

  // Verify encryption at rest: raw stored payload contains NO plaintext lesson title or IEP digest.
  const rawStored = await dataStore.getItem(
    _reserveStorageKeys.learnerDataStorageKey("acct-parent-1", "learner-maya"),
  );
  assert.ok(rawStored, "encrypted blob must be persisted");
  assert.equal(rawStored.includes("Secret Personalized Lesson"), false, "plaintext title must never appear at rest");
  assert.equal(rawStored.includes("sha256:iep-maya-v1"), false, "learner context digest must be encrypted at rest");
  const parsedBlob = JSON.parse(rawStored);
  assert.equal(parsedBlob.alg, "AES-GCM");
  assert.ok(parsedBlob.iv && parsedBlob.ciphertext);

  // Verify per-learner key is stored in secure keyStore.
  const storedKey = await keyStore.getItem(
    _reserveStorageKeys.learnerKeyStorageKey("acct-parent-1", "learner-maya"),
  );
  assert.ok(storedKey, "per-learner key must be stored in secure keyStore");

  // Network is now cut: open all 3 personalized lessons from encrypted local reserve and queue responses.
  const openedIds: string[] = [];
  for (let i = 0; i < 3; i += 1) {
    const opened = await manager.openNextOfflineEnvelope({
      accountId: "acct-parent-1",
      learnerId: "learner-maya",
      tutorSlug: "nova",
      expectedContextDigest: "sha256:iep-maya-v1",
      nowMs: nowMs + i * 3600_000,
    });
    assert.equal(opened.ok, true, `offline lesson ${i + 1} should open`);
    if (opened.ok) {
      openedIds.push(opened.envelope.envelopeId);
      assert.equal(opened.remainingCount, 2 - i);
      assert.deepEqual(opened.envelope.accommodationsApplied, ["read_aloud", "extended_time", "reduced_choices"]);
      await manager.queueOfflineResponse({
        accountId: "acct-parent-1",
        learnerId: "learner-maya",
        envelopeId: opened.envelope.envelopeId,
        reserveItemId: opened.envelope.reserveItemId,
        tutorSlug: "nova",
        stepId: "practice-1",
        response: { answer: "4 mph" },
        completed: true,
        nowMs: nowMs + i * 3600_000 + 60_000,
      });
    }
  }
  assert.deepEqual(openedIds, ["lesson-1", "lesson-2", "lesson-3"]);

  // 4th offline open sees empty reserve.
  const fourth = await manager.openNextOfflineEnvelope({
    accountId: "acct-parent-1",
    learnerId: "learner-maya",
    tutorSlug: "nova",
    nowMs: nowMs + 4 * 3600_000,
  });
  assert.deepEqual(fourth, { ok: false, reason: "empty" });

  // Offline responses are encrypted at rest and flush cleanly when network returns.
  const rawQueue = await dataStore.getItem(
    _reserveStorageKeys.learnerQueueStorageKey("acct-parent-1", "learner-maya"),
  );
  assert.ok(rawQueue);
  assert.equal(rawQueue.includes("4 mph"), false, "queued learner responses must be encrypted at rest");

  const uploaded: string[] = [];
  let failSecondOnce = true;
  const flush1 = await manager.flushOfflineResponses({
    accountId: "acct-parent-1",
    learnerId: "learner-maya",
    uploadResponse: async (entry) => {
      if (entry.envelopeId === "lesson-2" && failSecondOnce) {
        failSecondOnce = false;
        return false;
      }
      uploaded.push(entry.envelopeId);
      return true;
    },
  });
  assert.equal(flush1.uploaded, 2);
  assert.equal(flush1.failed, 1);
  assert.equal(flush1.remaining, 1);

  const flush2 = await manager.flushOfflineResponses({
    accountId: "acct-parent-1",
    learnerId: "learner-maya",
    uploadResponse: async (entry) => {
      assert.equal(entry.attempts, 1);
      uploaded.push(entry.envelopeId);
      return true;
    },
  });
  assert.equal(flush2.uploaded, 1);
  assert.equal(flush2.remaining, 0);
  assert.deepEqual(uploaded.sort(), ["lesson-1", "lesson-2", "lesson-3"]);
});

const queueScope = { accountId: "offline-account", learnerId: "offline-learner" };
const offlineResponse = {
  ...queueScope,
  envelopeId: "offline-envelope",
  reserveItemId: "offline-reserve",
  tutorSlug: "nova",
  stepId: "try-it",
  response: { answer: "synthetic answer" },
};

function deferred() {
  let resolve!: () => void;
  const promise = new Promise<void>((done) => { resolve = done; });
  return { promise, resolve };
}

test("concurrent answers and a completion survive local append, key creation, and restart", async () => {
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });
  const otherManager = new ReserveOfflineSyncManager({ keyStore, dataStore });

  await Promise.all([
    manager.queueOfflineResponse({ ...offlineResponse, id: "answer-1" }),
    otherManager.queueOfflineResponse({ ...offlineResponse, id: "answer-2", stepId: "reflect" }),
    manager.queueOfflineResponse({ ...offlineResponse, id: "finish", stepId: "complete", completed: true }),
  ]);

  const restored = new ReserveOfflineSyncManager({ keyStore, dataStore });
  const entries = await restored.getQueuedOfflineResponses(queueScope);
  assert.deepEqual(entries.map(({ id, completed }) => [id, completed]), [
    ["answer-1", false], ["answer-2", false], ["finish", true],
  ]);
  assert.deepEqual(await restored.getAccountReserveLearnerIds(queueScope.accountId), [queueScope.accountId, queueScope.learnerId]);
  assert.deepEqual(await restored.getAccountReserveLearnerIds("different-account"), ["different-account"]);
});

test("overlapping flushes leave new answers and completion queued and retain only unacknowledged work", async () => {
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });
  await manager.queueOfflineResponse({ ...offlineResponse, id: "synced" });
  await manager.queueOfflineResponse({ ...offlineResponse, id: "retry" });

  const uploading = deferred();
  const reconnect = deferred();
  const flush = manager.flushOfflineResponses({
    ...queueScope,
    uploadResponse: async (entry) => {
      if (entry.id === "retry") return false;
      uploading.resolve();
      await reconnect.promise;
      return true;
    },
  });
  await uploading.promise;
  await Promise.all([
    manager.queueOfflineResponse({ ...offlineResponse, id: "next-answer" }),
    manager.queueOfflineResponse({ ...offlineResponse, id: "finish", completed: true }),
  ]);

  const recovered = new ReserveOfflineSyncManager({ keyStore, dataStore });
  const uploaded: Array<[string, number]> = [];
  const secondFlush = recovered.flushOfflineResponses({
    ...queueScope,
    uploadResponse: async ({ id, attempts }) => {
      uploaded.push([id, attempts]);
      return true;
    },
  });
  reconnect.resolve();
  assert.deepEqual(await flush, { uploaded: 1, remaining: 3, failed: 1 });
  assert.deepEqual(await secondFlush, { uploaded: 3, remaining: 0, failed: 0 });
  assert.deepEqual(uploaded, [["retry", 1], ["next-answer", 0], ["finish", 0]]);
});

test("a failed storage write leaves the previous snapshot intact and prevents a local save receipt", async () => {
  const keyStore = createInMemoryReserveStore();
  const stored = createInMemoryReserveStore();
  const queueKey = _reserveStorageKeys.learnerQueueStorageKey(queueScope.accountId, queueScope.learnerId);
  let full = false;
  const dataStore = {
    ...stored,
    async setItem(key: string, value: string) {
      if (full && key === queueKey) throw new Error("Storage is full");
      await stored.setItem(key, value);
    },
  };
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });
  await manager.queueOfflineResponse({ ...offlineResponse, id: "first" });
  full = true;
  await assert.rejects(manager.queueOfflineResponse({ ...offlineResponse, id: "retry" }), /Storage is full/);
  const restored = new ReserveOfflineSyncManager({ keyStore, dataStore });
  assert.deepEqual((await restored.getQueuedOfflineResponses(queueScope)).map(({ id }) => id), ["first"]);

  full = false;
  await restored.queueOfflineResponse({ ...offlineResponse, id: "retry" });
  await restored.queueOfflineResponse({ ...offlineResponse, id: "retry" });
  assert.deepEqual((await restored.getQueuedOfflineResponses(queueScope)).map(({ id }) => id), ["first", "retry"]);
});

test("replay keeps completion behind a failed answer to the same lesson across restart", async () => {
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });
  await manager.queueOfflineResponse({ ...offlineResponse, id: "answer" });
  await manager.queueOfflineResponse({ ...offlineResponse, id: "finish", completed: true });
  const calls: string[] = [];
  assert.deepEqual(await manager.flushOfflineResponses({
    ...queueScope,
    uploadResponse: async ({ id }) => {
      calls.push(id);
      return false;
    },
  }), { uploaded: 0, remaining: 2, failed: 1 });
  assert.deepEqual(calls, ["answer"]);

  const restored = new ReserveOfflineSyncManager({ keyStore, dataStore });
  assert.deepEqual(await restored.flushOfflineResponses({
    ...queueScope,
    uploadResponse: async ({ id }) => {
      calls.push(id);
      return true;
    },
  }), { uploaded: 2, remaining: 0, failed: 0 });
  assert.deepEqual(calls, ["answer", "answer", "finish"]);
});

test("opening a known legacy learner reindexes a v1 queue under a distinct account ID", async () => {
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });
  const nowMs = Date.parse("2026-11-27T12:00:00Z");
  await manager.syncAfterSession({ ...queueScope, nowMs, fetchReserve: async () => [makeEnvelope({ learnerId: queueScope.learnerId })] });
  await manager.queueOfflineResponse({ ...offlineResponse, id: "legacy-answer" });
  await dataStore.removeItem(_reserveStorageKeys.accountLearnersIndexKey(queueScope.accountId));

  const restored = new ReserveOfflineSyncManager({ keyStore, dataStore });
  assert.deepEqual(await restored.getAccountReserveLearnerIds(queueScope.accountId), [queueScope.accountId]);
  assert.equal((await restored.openNextOfflineEnvelope({ ...queueScope, nowMs })).ok, true);
  assert.deepEqual(await restored.getAccountReserveLearnerIds(queueScope.accountId), [queueScope.accountId, queueScope.learnerId]);
  assert.equal((await restored.getQueuedOfflineResponses(queueScope))[0]?.id, "legacy-answer");
});

test("rejects expired envelopes, envelopes missing passing gateReceipts, and stale learnerContextDigest", async () => {
  const nowMs = Date.parse("2026-11-27T12:00:00Z");
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });

  assert.equal(hasPassingGateReceipts({ gateReceipts: null }), false);
  assert.equal(hasPassingGateReceipts({ gateReceipts: { allPassed: false } }), false);
  assert.equal(
    hasPassingGateReceipts({ gateReceipts: { allPassed: true, accommodations: { passed: false } } }),
    false,
  );
  assert.equal(
    hasPassingGateReceipts({ gateReceipts: { allPassed: true, accommodations: { passed: true } } }),
    true,
  );

  const sync = await manager.syncAfterSession({
    accountId: "acct-1",
    learnerId: "learner-1",
    expectedContextDigest: "sha256:ctx-v1",
    nowMs,
    fetchReserve: async () => [
      makeEnvelope({
        envelopeId: "expired-env",
        learnerId: "learner-1",
        learnerContextDigest: "sha256:ctx-v1",
        expiresAt: new Date(nowMs - 1000).toISOString(),
      }),
      makeEnvelope({
        envelopeId: "no-receipts-env",
        learnerId: "learner-1",
        learnerContextDigest: "sha256:ctx-v1",
        gateReceipts: null,
      }),
      makeEnvelope({
        envelopeId: "failed-gate-env",
        learnerId: "learner-1",
        learnerContextDigest: "sha256:ctx-v1",
        gateReceipts: { allPassed: true, readability: { passed: false } },
      }),
      makeEnvelope({
        envelopeId: "wrong-digest-env",
        learnerId: "learner-1",
        learnerContextDigest: "sha256:old-iep",
      }),
      makeEnvelope({
        envelopeId: "valid-env",
        learnerId: "learner-1",
        learnerContextDigest: "sha256:ctx-v1",
      }),
    ],
  });

  assert.equal(sync.syncedCount, 1);
  assert.equal(sync.belowMinimum, true);
  assert.equal(sync.rejectedExpired, 1);
  assert.equal(sync.rejectedMissingReceipts, 2);
  assert.equal(sync.rejectedContextMismatch, 1);

  // Opening with an amended IEP context digest refuses the stale envelope.
  const mismatchOpen = await manager.openNextOfflineEnvelope({
    accountId: "acct-1",
    learnerId: "learner-1",
    expectedContextDigest: "sha256:ctx-v2-amended",
    nowMs,
  });
  assert.deepEqual(mismatchOpen, { ok: false, reason: "context_digest_mismatch" });

  // Opening after 7-day TTL expiry refuses the expired envelope.
  const expiredOpen = await manager.openNextOfflineEnvelope({
    accountId: "acct-1",
    learnerId: "learner-1",
    expectedContextDigest: "sha256:ctx-v1",
    nowMs: nowMs + DEFAULT_RESERVE_TTL_MS + 1000,
  });
  assert.deepEqual(expiredOpen, { ok: false, reason: "expired" });
});

test("authenticated XOR+HMAC-SHA256 fallback encrypts, decrypts, and rejects tampered ciphertext", async () => {
  const nowMs = Date.parse("2026-11-27T12:00:00Z");
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({
    keyStore,
    dataStore,
    preferFallbackCrypto: true,
  });

  await manager.syncAfterSession({
    accountId: "acct-fallback",
    learnerId: "learner-fallback",
    nowMs,
    fetchReserve: async () => [makeEnvelope({ envelopeId: "fb-1", learnerId: "learner-fallback" })],
  });

  const dataKey = _reserveStorageKeys.learnerDataStorageKey("acct-fallback", "learner-fallback");
  const raw = await dataStore.getItem(dataKey);
  assert.ok(raw);
  const blob = JSON.parse(raw);
  assert.equal(blob.alg, "XOR-HMAC-SHA256");
  assert.ok(blob.tag, "HMAC authentication tag must be present");

  // Valid decrypt works.
  const opened = await manager.openNextOfflineEnvelope({
    accountId: "acct-fallback",
    learnerId: "learner-fallback",
    nowMs,
    markConsumed: false,
  });
  assert.equal(opened.ok, true);

  // Tamper with ciphertext: HMAC verification must reject it.
  const tampered = { ...blob, ciphertext: blob.ciphertext.slice(0, -4) + "AAAA" };
  await dataStore.setItem(dataKey, JSON.stringify(tampered));
  const afterTamper = await manager.openNextOfflineEnvelope({
    accountId: "acct-fallback",
    learnerId: "learner-fallback",
    nowMs,
  });
  assert.deepEqual(afterTamper, { ok: false, reason: "key_missing_or_corrupt" });
});

test("minor device data policy: purgeLearnerReserveOfflineData wipes envelopes, queued responses, and per-learner key on sign-out / account switch", async () => {
  const nowMs = Date.parse("2026-11-27T12:00:00Z");
  const keyStore = createInMemoryReserveStore();
  const dataStore = createInMemoryReserveStore();
  const manager = new ReserveOfflineSyncManager({ keyStore, dataStore });

  await manager.syncAfterSession({
    accountId: "acct-family-1",
    learnerId: "learner-minor-7",
    nowMs,
    fetchReserve: async () => [
      makeEnvelope({ envelopeId: "m-1", learnerId: "learner-minor-7" }),
      makeEnvelope({ envelopeId: "m-2", learnerId: "learner-minor-7" }),
    ],
  });
  await manager.queueOfflineResponse({
    accountId: "acct-family-1",
    learnerId: "learner-minor-7",
    envelopeId: "m-1",
    reserveItemId: "rsv-m-1",
    tutorSlug: "nova",
    stepId: "practice-1",
    response: { answer: "A" },
    nowMs,
  });

  // Also store another learner's data to confirm purge is learner-scoped.
  await manager.syncAfterSession({
    accountId: "acct-family-1",
    learnerId: "learner-sibling-9",
    nowMs,
    fetchReserve: async () => [makeEnvelope({ envelopeId: "s-1", learnerId: "learner-sibling-9" })],
  });

  assert.equal(await manager.localReserveDepth({ accountId: "acct-family-1", learnerId: "learner-minor-7", nowMs }), 2);

  // Sign-out / account switch purge (with learnerId only — index resolves all accounts for that learner).
  const purged = await purgeLearnerReserveOfflineData("learner-minor-7", { keyStore, dataStore });
  assert.deepEqual(purged.purgedAccounts, ["acct-family-1"]);

  assert.equal(
    await keyStore.getItem(_reserveStorageKeys.learnerKeyStorageKey("acct-family-1", "learner-minor-7")),
    null,
    "per-learner encryption key must be wiped on sign-out",
  );
  assert.equal(
    await dataStore.getItem(_reserveStorageKeys.learnerDataStorageKey("acct-family-1", "learner-minor-7")),
    null,
    "cached envelopes must be wiped on sign-out",
  );
  assert.equal(
    await dataStore.getItem(_reserveStorageKeys.learnerQueueStorageKey("acct-family-1", "learner-minor-7")),
    null,
    "queued offline responses must be wiped on sign-out",
  );
  assert.equal(
    await manager.localReserveDepth({ accountId: "acct-family-1", learnerId: "learner-minor-7", nowMs }),
    0,
  );

  // Sibling's encrypted reserve remains intact.
  assert.equal(
    await manager.localReserveDepth({ accountId: "acct-family-1", learnerId: "learner-sibling-9", nowMs }),
    1,
  );
});
