import { createMemoryStore, type KeyValueStore } from "@/lib/offline/storage";
import { EngagementLifecycleOutbox, engagementOutboxStorageKey } from "@/lib/lesson-shell/redteamD03/engagementLifecycle";
import {
  ChunkedValueTooLargeError,
  createChunkedKeyValueStore,
} from "@mobile/lib/chunkedSecureKeyValueStore";

const scope = { accountId: "account-a", tenantId: "tenant-a", learnerId: "learner-a", sessionId: "session-a" };

function utf8Bytes(value: string): number {
  return new TextEncoder().encode(value).length;
}

function limitedStore() {
  const base = createMemoryStore();
  const writes: Array<{ key: string; value: string }> = [];
  const store: KeyValueStore = {
    getItem: (key) => base.getItem(key),
    async setItem(key, value) {
      if (utf8Bytes(value) > 2_048) throw new Error("SecureStore value exceeds 2048 bytes");
      writes.push({ key, value });
      await base.setItem(key, value);
    },
    removeItem: (key) => base.removeItem(key),
  };
  return { base, store, writes };
}

function success(body: { events: Array<{ clientEventId: string }> }) {
  return {
    status: 200,
    body: {
      contractVersion: "lesson-engagement-events.v1",
      results: body.events.map((event) => ({ clientEventId: event.clientEventId, status: "recorded" })),
    },
  };
}

describe("chunked secure key-value store", () => {
  it("round-trips a 20KB outbox with multibyte step metadata under the secure-value limit", async () => {
    const { base, store, writes } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    const value = JSON.stringify({ runs: [{ scope: { stepId: `🌱é${"𐐷".repeat(5_100)}` } }] });

    await chunked.setItem("outbox", value);

    expect(utf8Bytes(value)).toBeGreaterThan(20_000);
    expect(await chunked.getItem("outbox")).toBe(value);
    const manifest = JSON.parse((await base.getItem("outbox")) ?? "{}") as { gen: number; n: number };
    expect(manifest.n).toBeGreaterThan(1);
    const chunks = await Promise.all(Array.from({ length: manifest.n }, (_, i) => base.getItem(`outbox.g${manifest.gen}.c${i}`)));
    expect(chunks.every((chunk) => chunk !== null && utf8Bytes(chunk) <= 1_800)).toBe(true);
    expect(writes.every(({ value: written }) => utf8Bytes(written) <= 2_048)).toBe(true);
  });

  it("keeps four-byte code points intact at chunk boundaries and within 2KB", async () => {
    const { base, store } = limitedStore();
    const chunked = createChunkedKeyValueStore(store, { maxChunkBytes: 1_800 });
    const value = "😀".repeat(20_000);

    await chunked.setItem("unicode", value);

    const manifest = JSON.parse((await base.getItem("unicode")) ?? "{}") as { gen: number; n: number };
    for (let index = 0; index < manifest.n; index += 1) {
      const chunk = (await base.getItem(`unicode.g${manifest.gen}.c${index}`)) ?? "";
      expect(utf8Bytes(chunk)).toBeLessThanOrEqual(2_048);
      expect(Array.from(chunk).every((point) => {
        const codePoint = point.codePointAt(0)!;
        return codePoint < 0xd800 || codePoint > 0xdfff;
      })).toBe(true);
    }
    expect(await chunked.getItem("unicode")).toBe(value);
  });

  it("resumes the sequence and replays a pending batch unchanged after restart", async () => {
    const { store } = limitedStore();
    const firstStore = createChunkedKeyValueStore(store);
    const first = new EngagementLifecycleOutbox(firstStore, { uuid: () => "run-a" });
    await first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    const request: unknown[] = [];
    await first.flush(scope, async (_sentScope, batchId, body) => {
      request.push(batchId, body);
      throw new Error("response lost");
    });

    const restartedStore = createChunkedKeyValueStore(store);
    const restarted = new EngagementLifecycleOutbox(restartedStore, { uuid: () => "unused-run" });
    const next = await restarted.enqueue(scope, { type: "app_backgrounded" });
    expect(next?.clientEventId).toBe("run-a:1");
    const replay: unknown[] = [];
    await restarted.flush(scope, async (_sentScope, batchId, body) => {
      replay.push(batchId, body);
      return success(body);
    });

    expect(replay[0]).toEqual(request[0]);
    expect(replay[1]).toEqual(request[1]);
  });

  it("preserves the old value after an interrupted chunk write and replaces it cleanly later", async () => {
    const base = createMemoryStore();
    let chunkWriteCount = 0;
    let failOnChunkWrite = 0;
    const store: KeyValueStore = {
      getItem: (key) => base.getItem(key),
      async setItem(key, value) {
        if (key.includes(".g") && key.includes(".c")) {
          chunkWriteCount += 1;
          if (chunkWriteCount === failOnChunkWrite) throw new Error("interrupted");
        }
        await base.setItem(key, value);
      },
      removeItem: (key) => base.removeItem(key),
    };
    const chunked = createChunkedKeyValueStore(store, { maxChunkBytes: 8, maxChunks: 16 });
    const oldValue = "old-value";
    const nextValue = "new-value-with-several-chunks";
    await chunked.setItem("key", oldValue);
    chunkWriteCount = 0;
    failOnChunkWrite = 2;

    await expect(chunked.setItem("key", nextValue)).rejects.toThrow("interrupted");
    expect(await chunked.getItem("key")).toBe(oldValue);
    failOnChunkWrite = 0;
    await chunked.setItem("key", nextValue);
    expect(await chunked.getItem("key")).toBe(nextValue);

    const manifest = JSON.parse((await base.getItem("key")) ?? "{}") as { gen: number; n: number };
    expect(await base.getItem(`key.g1.c0`)).toBeNull();
    for (let index = manifest.n; index < 16; index += 1) {
      expect(await base.getItem(`key.g${manifest.gen}.c${index}`)).toBeNull();
    }
  });

  it("fails closed when an outbox chunk is missing", async () => {
    const { base, store } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    const outbox = new EngagementLifecycleOutbox(chunked, { uuid: () => "run-a" });
    await outbox.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    await outbox.flush(scope, async () => { throw new Error("response lost"); });
    const key = engagementOutboxStorageKey(scope.accountId);
    const manifest = JSON.parse((await base.getItem(key)) ?? "{}") as { gen: number };
    await base.removeItem(`${key}.g${manifest.gen}.c0`);
    const rawManifest = await base.getItem(key);
    let sends = 0;
    const restarted = new EngagementLifecycleOutbox(createChunkedKeyValueStore(store));

    expect((await restarted.enqueue(scope, { type: "app_foregrounded" }))?.snapshot.status).toBe("failed");
    await expect(restarted.flush(scope, async () => {
      sends += 1;
      return { status: 200, body: null };
    })).resolves.toMatchObject({ status: "failed", error: "storage", pendingCount: 0 });
    expect(sends).toBe(0);
    expect(await base.getItem(key)).toBe(rawManifest);
  });

  it("rejects an oversized value before writing anything", async () => {
    const { store, writes } = limitedStore();
    const chunked = createChunkedKeyValueStore(store, { maxChunkBytes: 8, maxChunks: 2 });

    await expect(chunked.setItem("too-large", "x".repeat(17))).rejects.toBeInstanceOf(ChunkedValueTooLargeError);
    expect(writes).toHaveLength(0);
  });

  it("removes the manifest and its chunks, including a corrupt manifest", async () => {
    const { base, store } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    await chunked.setItem("remove-me", "🌟".repeat(2_000));
    const manifest = JSON.parse((await base.getItem("remove-me")) ?? "{}") as { gen: number; n: number };
    await chunked.removeItem("remove-me");
    expect(await base.getItem("remove-me")).toBeNull();
    for (let index = 0; index < manifest.n; index += 1) {
      expect(await base.getItem(`remove-me.g${manifest.gen}.c${index}`)).toBeNull();
    }

    await base.setItem("corrupt", "{bad");
    await chunked.removeItem("corrupt");
    expect(await base.getItem("corrupt")).toBeNull();
  });

  it("stores 120 events and a frozen 50-event batch without exceeding the secure-value limit", async () => {
    const { store, writes } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    const outbox = new EngagementLifecycleOutbox(chunked, { maxEvents: 120, uuid: () => "run-a" });
    for (let index = 0; index < 120; index += 1) {
      await outbox.enqueue({ ...scope, stepId: `🌱-${index}` }, {
        type: "meaningful_interaction",
        interaction: "stage_input",
      });
    }

    await expect(outbox.flush(scope, async (_sentScope, _batchId, body) => {
      expect(body.events).toHaveLength(50);
      throw new Error("response lost");
    })).resolves.toMatchObject({ status: "offline", pendingCount: 120 });
    expect(writes.length).toBeGreaterThan(0);
    expect(writes.every(({ value }) => utf8Bytes(value) <= 2_048)).toBe(true);
    expect((await chunked.getItem(engagementOutboxStorageKey(scope.accountId))).length).toBeGreaterThan(20_000);
  });

  it("pins a quota-limited batch through refusal and retries its exact body and key", async () => {
    const { store, writes } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    const first = new EngagementLifecycleOutbox(chunked, { maxEvents: 1, uuid: () => "run-a" });
    const second = new EngagementLifecycleOutbox(chunked, { maxEvents: 1, uuid: () => "unused-run" });
    await first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    const original: unknown[] = [];
    await first.flush(scope, async (_sentScope, batchId, body) => {
      original.push(batchId, body);
      throw new Error("response lost");
    });
    const sameSession = await second.enqueue(scope, { type: "app_backgrounded" });
    const anotherSession = await second.enqueue({ ...scope, sessionId: "next-session" }, { type: "app_backgrounded" });
    expect(sameSession).toMatchObject({ clientEventId: null, snapshot: { status: "failed", pendingCount: 1, droppedCount: 1 } });
    expect(anotherSession).toMatchObject({ clientEventId: null, snapshot: { status: "failed", pendingCount: 1, droppedCount: 2 } });
    const retry: unknown[] = [];
    await new EngagementLifecycleOutbox(createChunkedKeyValueStore(store)).flush(scope, async (_sentScope, batchId, body) => {
      retry.push(batchId, body);
      return success(body);
    });
    expect(retry.slice(0, 2)).toEqual(original);
    expect((await first.snapshot(scope)).pendingCount).toBe(0);
    expect(writes.every(({ value }) => utf8Bytes(value) <= 2_048)).toBe(true);
  });

  it("merges an enqueue made by another instance while a chunked-store send is in flight", async () => {
    const { store } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    const first = new EngagementLifecycleOutbox(chunked, { maxEvents: 10, uuid: () => "run-a" });
    const second = new EngagementLifecycleOutbox(chunked, { maxEvents: 10, uuid: () => "run-b" });
    await first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" });
    let releaseSend!: () => void;
    let startedSend!: () => void;
    const started = new Promise<void>((resolve) => { startedSend = resolve; });
    const gate = new Promise<void>((resolve) => { releaseSend = resolve; });
    const sentSessions: string[] = [];
    const flushing = first.flush(scope, async (_sentScope, _batchId, body) => {
      sentSessions.push(_sentScope.sessionId);
      startedSend();
      await gate;
      return success(body);
    });
    await started;
    await second.enqueue({ ...scope, sessionId: "concurrent" }, { type: "meaningful_interaction", interaction: "stage_input" });
    releaseSend();
    await flushing;

    const persisted = JSON.parse((await chunked.getItem(engagementOutboxStorageKey(scope.accountId))) ?? "{}") as {
      runs: Array<{ scope: { sessionId: string }; events: Array<{ event: { seq: number } }> }>;
    };
    expect(sentSessions).toEqual(["session-a", "concurrent"]);
    expect(persisted.runs.map(({ scope: runScope }) => runScope.sessionId)).toEqual(["session-a"]);
    expect((await first.snapshot(scope)).pendingCount).toBe(0);
  });

  it("retains concurrent events from separate outbox instances over one chunked store", async () => {
    const { store } = limitedStore();
    const chunked = createChunkedKeyValueStore(store);
    const first = new EngagementLifecycleOutbox(chunked, { uuid: () => "run-a" });
    const second = new EngagementLifecycleOutbox(chunked, { uuid: () => "run-b" });

    await Promise.all([
      first.enqueue(scope, { type: "meaningful_interaction", interaction: "navigation" }),
      second.enqueue({ ...scope, sessionId: "second" }, { type: "meaningful_interaction", interaction: "stage_input" }),
    ]);

    const persisted = JSON.parse((await chunked.getItem(engagementOutboxStorageKey(scope.accountId))) ?? "{}") as {
      runs: Array<{ runId: string; events: Array<{ event: { seq: number } }> }>;
    };
    expect(persisted.runs).toHaveLength(2);
    expect(persisted.runs.map((run) => [run.runId, run.events.map(({ event }) => event.seq)])).toEqual([
      ["run-a", [0]],
      ["run-b", [0]],
    ]);
  });
});
