import { describe, expect, it } from "vitest";
import { createMemoryStore, type KeyValueStore } from "@/lib/offline/storage";
import {
  EngagementLifecycleOutbox,
  engagementOutboxStorageKey,
  purgeEngagementOutbox,
  type EngagementScope,
} from "./engagementLifecycle";

const scope: EngagementScope = {
  accountId: "account-a",
  tenantId: "tenant-a",
  learnerId: "learner-a",
  sessionId: "session-a",
};

function makeOutbox(
  store: KeyValueStore,
  prefix = "test",
  options: { isAccountActive?: (accountId: string) => boolean } = {},
) {
  let id = 0;
  return new EngagementLifecycleOutbox(store, {
    uuid: () => `${prefix}-${++id}`,
    now: () => Date.parse("2026-10-29T12:00:00.000Z"),
    ...options,
  });
}

function inspectableStore() {
  const values = new Map<string, string>();
  let writes = 0;
  const store: KeyValueStore = {
    async getItem(key) { return values.get(key) ?? null; },
    async setItem(key, value) { writes += 1; values.set(key, value); },
    async removeItem(key) { values.delete(key); },
  };
  return { store, values, writes: () => writes };
}

function trackedStore(seed: Record<string, string> = {}) {
  const base = createMemoryStore(seed);
  let mutations = 0;
  const store: KeyValueStore = {
    getItem: (key) => base.getItem(key),
    async setItem(key, value) {
      mutations += 1;
      await base.setItem(key, value);
    },
    async removeItem(key) {
      mutations += 1;
      await base.removeItem(key);
    },
  };
  return { base, store, resetMutations: () => { mutations = 0; }, mutations: () => mutations };
}

describe("engagement lifecycle outbox", () => {
  it("coalesces duplicate transitions and allocates stable sequential event ids", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    const first = await outbox.enqueue(scope, { type: "visibility_hidden" });

    await expect(outbox.enqueue(scope, { type: "visibility_hidden" })).resolves.toBeNull();
    await outbox.enqueue(scope, { type: "visibility_visible" });
    const again = await outbox.enqueue(scope, { type: "visibility_hidden" });
    const raw = await store.getItem(engagementOutboxStorageKey(scope.accountId));
    const events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: { clientEventId: string; seq: number } }) => event);

    expect(first?.clientEventId).toBe("test-1:0");
    expect(again?.clientEventId).toBe("test-1:2");
    expect(events.map((event: { seq: number }) => event.seq)).toEqual([0, 1, 2]);
  });

  it("reuses the persisted body and idempotency key after a network failure and restart", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "answer_submitted" });
    const firstRequest: unknown[] = [];

    await expect(outbox.flush(scope, async (_scope, key, body) => {
      firstRequest.push(key, body);
      throw new Error("offline");
    })).resolves.toMatchObject({ status: "offline", pendingCount: 1 });

    const restarted = makeOutbox(store);
    const retry: unknown[] = [];
    await restarted.flush(scope, async (_scope, key, body) => {
      retry.push(key, body);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });

    expect(retry).toEqual(firstRequest);
    expect(await restarted.snapshot(scope)).toMatchObject({ pendingCount: 0 });
  });

  it("fails closed on corrupt JSON without changing the raw account record or sending", async () => {
    const key = engagementOutboxStorageKey(scope.accountId);
    const corrupt = "{not-json";
    const { base, store, mutations } = trackedStore({ [key]: corrupt });
    let ids = 0;
    const outbox = new EngagementLifecycleOutbox(store, { uuid: () => { ids += 1; return `id-${ids}`; } });
    let sends = 0;

    const enqueued = await outbox.enqueue(scope, { type: "app_backgrounded" });
    expect(enqueued?.snapshot).toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    await expect(outbox.flush(scope, async () => {
      sends += 1;
      return { status: 200, body: null };
    })).resolves.toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    expect(sends).toBe(0);
    expect(await base.getItem(key)).toBe(corrupt);
    expect(mutations()).toBe(0);
    expect(ids).toBe(0);
  });

  it("fails closed on storage read errors without generating or writing an event", async () => {
    let ids = 0;
    let writes = 0;
    const store: KeyValueStore = {
      async getItem() { throw new Error("storage unavailable"); },
      async setItem() { writes += 1; },
      async removeItem() { writes += 1; },
    };
    const outbox = new EngagementLifecycleOutbox(store, { uuid: () => { ids += 1; return `id-${ids}`; } });
    let sends = 0;

    expect((await outbox.enqueue(scope, { type: "app_backgrounded" }))?.snapshot)
      .toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    await expect(outbox.flush(scope, async () => {
      sends += 1;
      return { status: 200, body: null };
    })).resolves.toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    expect({ ids, writes, sends }).toEqual({ ids: 0, writes: 0, sends: 0 });
  });

  it.each(["malformed-event", "run-id-mismatch"])(
    "fails closed on a persisted batch with %s without rekeying or sending",
    async (mutation) => {
      const { base, store, resetMutations, mutations } = trackedStore();
      const seed = makeOutbox(store);
      await seed.enqueue(scope, { type: "app_backgrounded" });
      await seed.flush(scope, async () => { throw new Error("response lost"); });
      const key = engagementOutboxStorageKey(scope.accountId);
      const value = JSON.parse((await base.getItem(key)) ?? "{}");
      if (mutation === "malformed-event") value.runs[0].batch.body.events[0].unexpected = true;
      else value.runs[0].batch.body.runId = "different-run";
      const raw = JSON.stringify(value);
      await base.setItem(key, raw);
      resetMutations();
      let ids = 0;
      const restarted = new EngagementLifecycleOutbox(store, { uuid: () => { ids += 1; return `id-${ids}`; } });
      let sends = 0;

      expect((await restarted.enqueue(scope, { type: "app_foregrounded" }))?.snapshot.status).toBe("failed");
      await expect(restarted.flush(scope, async () => {
        sends += 1;
        return { status: 200, body: null };
      })).resolves.toMatchObject({ status: "failed", error: "storage" });
      expect(sends).toBe(0);
      expect(await base.getItem(key)).toBe(raw);
      expect(mutations()).toBe(0);
      expect(ids).toBe(0);
    },
  );

  it("fails closed when a run does not belong to its storage-key account", async () => {
    const { base, store, resetMutations, mutations } = trackedStore();
    await makeOutbox(store).enqueue(scope, { type: "app_backgrounded" });
    const key = engagementOutboxStorageKey(scope.accountId);
    const value = JSON.parse((await base.getItem(key)) ?? "{}");
    value.runs[0].scope.accountId = "other-account";
    const raw = JSON.stringify(value);
    await base.setItem(key, raw);
    resetMutations();
    let ids = 0;
    const outbox = new EngagementLifecycleOutbox(store, { uuid: () => { ids += 1; return `id-${ids}`; } });
    let sends = 0;

    expect((await outbox.enqueue(scope, { type: "app_foregrounded" }))?.snapshot.status).toBe("failed");
    await expect(outbox.flush(scope, async () => {
      sends += 1;
      return { status: 200, body: null };
    })).resolves.toMatchObject({ status: "failed", error: "storage" });
    expect(sends).toBe(0);
    expect(await base.getItem(key)).toBe(raw);
    expect(mutations()).toBe(0);
    expect(ids).toBe(0);
  });

  it("pins frozen batches at the cap and surfaces refused enqueues", async () => {
    const store = createMemoryStore();
    let id = 0;
    const first = new EngagementLifecycleOutbox(store, { uuid: () => `id-${++id}`, maxEvents: 1 });
    await first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    const firstRequest: unknown[] = [];
    await first.flush(scope, async (_sentScope, batchId, body) => {
      firstRequest.push(batchId, body);
      throw new Error("response lost");
    });

    const sameSession = await first.enqueue(scope, { type: "app_backgrounded" });
    const otherSession = await first.enqueue({ ...scope, sessionId: "later-session" }, { type: "app_backgrounded" });
    expect(sameSession).toMatchObject({ clientEventId: null, snapshot: { status: "failed", pendingCount: 1, droppedCount: 1 } });
    expect(otherSession).toMatchObject({ clientEventId: null, snapshot: { status: "failed", pendingCount: 1, droppedCount: 2 } });

    const retryRequest: unknown[] = [];
    await makeOutbox(store).flush(scope, async (_sentScope, batchId, body) => {
      retryRequest.push(batchId, body);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });
    expect(retryRequest).toEqual(firstRequest);
    expect((await makeOutbox(store).snapshot(scope)).pendingCount).toBe(0);
  });

  it("evicts only the oldest unbatched event and exposes the dropped count", async () => {
    const store = createMemoryStore();
    const outbox = new EngagementLifecycleOutbox(store, { uuid: () => "run-a", maxEvents: 1 });
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    const next = await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "stage_input" });

    const raw = await store.getItem(engagementOutboxStorageKey(scope.accountId));
    const events = JSON.parse(raw ?? "{}").runs[0].events.map(({ event }: { event: { seq: number } }) => event);
    expect(events.map((event: { seq: number }) => event.seq)).toEqual([1]);
    expect(next?.snapshot).toMatchObject({ status: "queued", pendingCount: 1, droppedCount: 1 });
  });

  it("prunes empty historical runs while keeping the active run", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    const earlier = { ...scope, sessionId: "earlier" };
    await outbox.enqueue(earlier, { type: "meaningful_interaction", interaction: "navigation" });
    await outbox.flush(earlier, async (_sentScope, _id, body) => ({
      status: 200,
      body: {
        contractVersion: "lesson-engagement-events.v1",
        results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
      },
    }));
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });

    const persisted = JSON.parse((await store.getItem(engagementOutboxStorageKey(scope.accountId)) ?? "{}"));
    expect(persisted.runs.map((run: { scope: EngagementScope }) => run.scope.sessionId)).toEqual([scope.sessionId]);
  });

  it("serializes concurrent enqueues across outbox instances over one store", async () => {
    const store = createMemoryStore();
    const first = makeOutbox(store, "first");
    const second = makeOutbox(store, "second");
    await Promise.all([
      first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" }),
      second.enqueue({ ...scope, sessionId: "second" }, { type: "meaningful_interaction", interaction: "stage_input" }),
    ]);

    const persisted = JSON.parse((await store.getItem(engagementOutboxStorageKey(scope.accountId)) ?? "{}"));
    expect(persisted.runs).toHaveLength(2);
    expect(persisted.runs.map((run: { events: Array<{ event: { seq: number } }> }) =>
      run.events.map(({ event }) => event.seq)).flat()).toEqual([0, 0]);
  });

  it("merges an enqueue made by another instance while a batch send is in flight", async () => {
    const store = createMemoryStore();
    const first = makeOutbox(store, "first");
    const second = makeOutbox(store, "second");
    await first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    let markSending!: () => void;
    const sending = new Promise<void>((resolve) => { markSending = resolve; });
    let finishSend!: () => void;
    const responseGate = new Promise<void>((resolve) => { finishSend = resolve; });
    const sent: Array<{ sessionId: string; clientEventId: string }> = [];
    const flush = first.flush(scope, async (_sentScope, _batchId, body) => {
      sent.push({ sessionId: _sentScope.sessionId, clientEventId: body.events[0].clientEventId });
      markSending();
      await responseGate;
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });
    await sending;
    await second.enqueue({ ...scope, sessionId: "concurrent" }, { type: "meaningful_interaction", interaction: "stage_input" });
    finishSend();
    await flush;

    const persisted = JSON.parse((await store.getItem(engagementOutboxStorageKey(scope.accountId)) ?? "{}"));
    expect(sent.map(({ sessionId }) => sessionId)).toEqual(["session-a", "concurrent"]);
    expect(sent.map(({ clientEventId }) => clientEventId)).toEqual(["first-1:0", "second-1:0"]);
    expect(persisted.runs.map((run: { scope: EngagementScope }) => run.scope.sessionId)).toEqual(["session-a"]);
    expect((await first.snapshot(scope)).pendingCount).toBe(0);
  });

  it.each([404, 501])("keeps the batch unavailable at %s and replays it unchanged", async (status) => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "engagement_paused", reason: "break" });
    const first: unknown[] = [];
    await expect(outbox.flush(scope, async (_scope, key, body) => {
      first.push(key, body);
      return { status, body: null };
    })).resolves.toMatchObject({ status: "unavailable", pendingCount: 1 });
    const second: unknown[] = [];
    await makeOutbox(store).flush(scope, async (_scope, key, body) => {
      second.push(key, body);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "duplicate" })),
        },
      };
    });
    expect(second).toEqual(first);
  });

  it("flushes only the exact active learner and tenant scope", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    const sibling = { ...scope, learnerId: "learner-b", sessionId: "sibling-session" };
    const otherTenant = { ...scope, tenantId: "tenant-b", sessionId: "tenant-session" };
    await outbox.enqueue(sibling, {
      type: "meaningful_interaction",
      interaction: "navigation",
    });
    await outbox.enqueue(otherTenant, {
      type: "meaningful_interaction",
      interaction: "navigation",
    });
    const sent: string[] = [];

    await outbox.flush(scope, async (sentScope, _key, body) => {
      sent.push(`${sentScope.tenantId}:${sentScope.learnerId}:${body.events.length}`);
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });

    expect(sent).toEqual(["tenant-a:learner-a:1"]);
    expect((await outbox.snapshot(sibling)).pendingCount).toBe(1);
    expect((await outbox.snapshot(otherTenant)).pendingCount).toBe(1);
  });

  it("drains pending runs from earlier sessions for the same learner and tenant", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    const earlierSession = { ...scope, sessionId: "session-earlier" };
    await outbox.enqueue(earlierSession, { type: "app_backgrounded" });
    await outbox.enqueue(scope, { type: "app_foregrounded" });
    const sent: Array<{ sessionId: string; runId: string }> = [];

    await outbox.flush(scope, async (sentScope, _key, body) => {
      sent.push({ sessionId: sentScope.sessionId, runId: body.runId });
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });

    expect(sent.map(({ sessionId }) => sessionId)).toEqual(["session-earlier", "session-a"]);
    expect((await outbox.snapshot(scope)).pendingCount).toBe(0);
  });

  it.each([
    [409, "session_closed"],
    [409, "not_a_lesson_shell_session"],
    [403, "operator_write_refused"],
  ] as const)("a terminal %i %s drops that session's events (counted) and does not block later sessions", async (status, code) => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    const closed = { ...scope, sessionId: "session-closed" };
    await outbox.enqueue(closed, { type: "app_backgrounded" });
    await outbox.enqueue(scope, { type: "app_foregrounded" });
    const sent: string[] = [];
    const sender = async (sentScope: EngagementScope, _key: string, body: { events: Array<{ clientEventId: string }> }) => {
      sent.push(sentScope.sessionId);
      if (sentScope.sessionId === closed.sessionId) return { status, body: { error: code, code } };
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    };

    await expect(outbox.flush(scope, sender)).resolves.toMatchObject({ status: "failed", pendingCount: 0, droppedCount: 1 });
    expect(sent).toEqual(["session-closed", "session-a"]);
    await outbox.enqueue(scope, { type: "app_backgrounded" });
    await expect(outbox.flush(scope, sender)).resolves.toMatchObject({ status: "confirmed", pendingCount: 0 });
    expect(sent).toEqual(["session-closed", "session-a", "session-a"]);
  });

  it("an idempotency_conflict drops only that frozen batch; later events get their own batch", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "app_backgrounded" });
    const keys: string[] = [];
    let conflicted = false;
    await outbox.flush(scope, async (_scope, key) => {
      keys.push(key);
      return { status: 503, body: { error: "unavailable" } };
    });
    await outbox.enqueue(scope, { type: "app_foregrounded" });
    await expect(outbox.flush(scope, async (_scope, key, body) => {
      keys.push(key);
      if (!conflicted) {
        conflicted = true;
        return { status: 409, body: { code: "idempotency_conflict" } };
      }
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    })).resolves.toMatchObject({ status: "failed", pendingCount: 0, droppedCount: 1 });
    expect(keys[0]).toBe(keys[1]);
    expect(keys[2]).not.toBe(keys[1]);
    expect(keys).toHaveLength(3);
  });

  it("an uncertain 5xx or unclassified 409 keeps the exact body and key queued", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "app_backgrounded" });
    const sent: string[] = [];
    for (const response of [{ status: 500, body: null }, { status: 409, body: { code: "something_else" } }]) {
      await expect(outbox.flush(scope, async (_scope, key, body) => {
        sent.push(JSON.stringify([key, body]));
        return response;
      })).resolves.toMatchObject({ status: "failed", pendingCount: 1, droppedCount: 0 });
    }
    expect(sent[0]).toBe(sent[1]);
  });

  it("rejects malformed receipts instead of confirming and sends no duration fields", async () => {
    const store = createMemoryStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "stage_input" });
    let sentBody: unknown;

    await expect(outbox.flush(scope, async (_scope, _key, body) => {
      sentBody = body;
      return { status: 200, body: { contractVersion: "wrong", results: [] } };
    })).resolves.toMatchObject({ status: "failed", error: "contract-invalid", pendingCount: 1 });

    const serialized = JSON.stringify(sentBody);
    expect(serialized).not.toMatch(/duration|activeTime|minutes|answer|emotion/i);
    expect(JSON.parse(serialized).events[0]).toHaveProperty("interaction", "stage_input");
  });

  it("serializes a pending enqueue before purge and leaves no account key", async () => {
    const { store, values } = inspectableStore();
    let releaseSet!: () => void;
    let startedSet!: () => void;
    const started = new Promise<void>((resolve) => { startedSet = resolve; });
    const gate = new Promise<void>((resolve) => { releaseSet = resolve; });
    let gateSet = true;
    const gatedStore: KeyValueStore = {
      getItem: (key) => store.getItem(key),
      async setItem(key, value) {
        if (gateSet) {
          gateSet = false;
          startedSet();
          await gate;
        }
        await store.setItem(key, value);
      },
      removeItem: (key) => store.removeItem(key),
    };
    const enqueue = makeOutbox(gatedStore).enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    await started;
    const purge = purgeEngagementOutbox(gatedStore, scope.accountId);
    releaseSet();
    await Promise.all([enqueue, purge]);
    expect(values.has(engagementOutboxStorageKey(scope.accountId))).toBe(false);
  });

  it("blocks late enqueue and flush after predicate and tombstone sign-out", async () => {
    const inactive = inspectableStore();
    const guarded = makeOutbox(inactive.store, "inactive", { isAccountActive: () => false });
    const inactiveEnqueue = await guarded.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    let inactiveSends = 0;
    const inactiveFlush = await guarded.flush(scope, async () => {
      inactiveSends += 1;
      return { status: 200, body: null };
    });
    expect(inactiveEnqueue?.snapshot).toMatchObject({ status: "failed", error: "account" });
    expect(inactiveFlush).toMatchObject({ status: "failed", error: "account" });
    expect(inactive.writes()).toBe(0);
    expect(inactiveSends).toBe(0);

    const tombstoned = inspectableStore();
    await purgeEngagementOutbox(tombstoned.store, scope.accountId);
    const lateOutbox = makeOutbox(tombstoned.store, "late");
    const lateEnqueue = await lateOutbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    let tombstoneSends = 0;
    const lateFlush = await lateOutbox.flush(scope, async () => {
      tombstoneSends += 1;
      return { status: 200, body: null };
    });
    expect(lateEnqueue?.snapshot).toMatchObject({ status: "failed", error: "account" });
    expect(lateFlush).toMatchObject({ status: "failed", error: "account" });
    expect(tombstoned.values.size).toBe(0);
    expect(tombstoneSends).toBe(0);
  });

  it("does not resurrect a purged record when an in-flight flush response arrives", async () => {
    const { store, values } = inspectableStore();
    const outbox = makeOutbox(store);
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    let releaseSend!: () => void;
    let startedSend!: () => void;
    const started = new Promise<void>((resolve) => { startedSend = resolve; });
    const gate = new Promise<void>((resolve) => { releaseSend = resolve; });
    const flushing = outbox.flush(scope, async (_sentScope, _batchId, body) => {
      startedSend();
      await gate;
      return {
        status: 200,
        body: {
          contractVersion: "lesson-engagement-events.v1",
          results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
        },
      };
    });
    await started;
    await purgeEngagementOutbox(store, scope.accountId);
    releaseSend();
    await expect(flushing).resolves.toMatchObject({ status: "failed", error: "account" });
    expect(values.has(engagementOutboxStorageKey(scope.accountId))).toBe(false);
  });

  it("allows writes when the same account becomes active again", async () => {
    const { store, values } = inspectableStore();
    let active = false;
    const outbox = makeOutbox(store, "reactivated", { isAccountActive: () => active });
    expect((await outbox.enqueue(scope, { type: "app_backgrounded" }))?.snapshot.error).toBe("account");
    await purgeEngagementOutbox(store, scope.accountId);
    expect(await outbox.snapshot(scope)).toMatchObject({ status: "idle", pendingCount: 0 });
    expect((await outbox.enqueue(scope, { type: "app_backgrounded" }))?.snapshot.error).toBe("account");

    active = true;
    const result = await outbox.enqueue(scope, { type: "app_foregrounded" });
    expect(result?.clientEventId).toBe("reactivated-1:0");
    expect(values.has(engagementOutboxStorageKey(scope.accountId))).toBe(true);
  });
});
