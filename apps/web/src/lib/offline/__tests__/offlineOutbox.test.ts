/**
 * Offline outbox tests (I1). Exercises the durable/idempotent/ordered/self-
 * healing guarantees against an in-memory store + a programmable fake fetch —
 * no device, no native modules.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, type KeyValueStore } from "../storage";
import {
  OfflineOutbox,
  pendingLessonShellCompletion,
  queueMasteryUpdate,
  queueLessonShellCompletion,
} from "../offlineOutbox";

/** Build a fake fetch that returns the queued statuses in order, then 200. */
function fakeFetch(statuses: Array<number | "network-error">) {
  let i = 0;
  const calls: Array<{ url: string; init: RequestInit }> = [];
  const fn = vi.fn(async (url: string, init: RequestInit) => {
    calls.push({ url, init });
    const outcome = statuses[i++] ?? 200;
    if (outcome === "network-error") throw new Error("offline");
    return { status: outcome, ok: outcome >= 200 && outcome < 300 } as Response;
  });
  return { fn: fn as unknown as typeof fetch, calls };
}

const API = "https://app.aivolearning.test";

describe("OfflineOutbox", () => {
  let store: KeyValueStore;
  let outbox: OfflineOutbox;

  beforeEach(() => {
    store = createMemoryStore();
    outbox = new OfflineOutbox(store);
  });

  it("queues a lesson-shell completion and persists it", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    const ops = await outbox.list();
    expect(ops).toHaveLength(1);
    expect(ops[0].id).toBe("lessonshell-complete:s1");
    expect(ops[0].endpoint).toBe("/api/bff/learning/api/learning/lesson-shell/s1/complete");
    expect(ops[0].attempts).toBe(0);
  });

  it("de-dupes enqueue by id (idempotent queue)", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    await queueLessonShellCompletion(outbox, "s1");
    expect(await outbox.size()).toBe(1);
  });

  it("flushes all ops on success and clears the queue, sending an idempotency key", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    await queueMasteryUpdate(outbox, { learnerId: "L1", skill: "phonics", level: 3, observationId: "o1" });
    const { fn, calls } = fakeFetch([200, 200]);

    const res = await outbox.flush({ fetchFn: fn, apiBase: API, authHeader: "Bearer t" });

    expect(res).toEqual({ sent: 2, kept: 0, deadLettered: 0 });
    expect(await outbox.size()).toBe(0);
    expect(calls[0].url).toBe(`${API}/api/bff/learning/api/learning/lesson-shell/s1/complete`);
    expect((calls[0].init.headers as Record<string, string>)["Idempotency-Key"]).toBe("lessonshell-complete:s1");
    expect((calls[0].init.headers as Record<string, string>).Authorization).toBe("Bearer t");
  });

  it("keeps ops queued and preserves order when offline (stops at first transient failure)", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    await queueLessonShellCompletion(outbox, "s2");
    const { fn } = fakeFetch(["network-error"]);

    const res = await outbox.flush({ fetchFn: fn, apiBase: API });

    expect(res.sent).toBe(0);
    expect(res.kept).toBe(2);
    const ops = await outbox.list();
    expect(ops.map((o) => o.id)).toEqual(["lessonshell-complete:s1", "lessonshell-complete:s2"]); // order preserved
    expect(ops[0].attempts).toBe(1); // first op was attempted
    expect(ops[1].attempts).toBe(0); // drain stopped before the second
  });

  it("retries a transient 5xx on the next flush, then succeeds", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    const first = fakeFetch([500]);
    await outbox.flush({ fetchFn: first.fn, apiBase: API });
    expect(await outbox.size()).toBe(1);

    const second = fakeFetch([200]);
    const res = await outbox.flush({ fetchFn: second.fn, apiBase: API });
    expect(res.sent).toBe(1);
    expect(await outbox.size()).toBe(0);
  });

  it("does NOT block later ops on a permanent 4xx, and dead-letters it after maxAttempts", async () => {
    await queueMasteryUpdate(outbox, { learnerId: "L1", skill: "x", level: 1, observationId: "bad" });
    await queueLessonShellCompletion(outbox, "s2");

    // 4xx for the poison op, 200 for the good one. maxAttempts=1 → dead-letter immediately.
    const { fn } = fakeFetch([400, 200]);
    const res = await outbox.flush({ fetchFn: fn, apiBase: API, maxAttempts: 1, now: () => 123 });

    expect(res.sent).toBe(1);
    expect(res.deadLettered).toBe(1);
    expect(await outbox.size()).toBe(0); // poison removed, good one sent
    const dlq = await outbox.deadLetters();
    expect(dlq).toHaveLength(1);
    expect(dlq[0].error).toBe("HTTP 400");
    expect(dlq[0].deadLetteredAt).toBe(123);
  });

  it("keeps a 4xx op queued (not dead-lettered) until it exceeds maxAttempts", async () => {
    await queueMasteryUpdate(outbox, { learnerId: "L1", skill: "x", level: 1, observationId: "o" });
    const { fn } = fakeFetch([400]);
    const res = await outbox.flush({ fetchFn: fn, apiBase: API, maxAttempts: 3 });
    expect(res.deadLettered).toBe(0);
    expect(await outbox.size()).toBe(1);
    expect((await outbox.list())[0].attempts).toBe(1);
  });

  it("treats 429 as transient (retry), not a dead-letter", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    const { fn } = fakeFetch([429]);
    const res = await outbox.flush({ fetchFn: fn, apiBase: API, maxAttempts: 1 });
    expect(res.deadLettered).toBe(0);
    expect(await outbox.size()).toBe(1);
  });

  it("flush on an empty queue is a no-op", async () => {
    const { fn } = fakeFetch([]);
    expect(await outbox.flush({ fetchFn: fn, apiBase: API })).toEqual({ sent: 0, kept: 0, deadLettered: 0 });
  });

  it("survives a corrupt stored value (degrades to empty, never throws)", async () => {
    await store.setItem("@aivo/outbox", "{not json");
    expect(await outbox.list()).toEqual([]);
  });
});

/**
 * P04 — the queue is the device-side durability of a finished lesson (the
 * write-ahead completion intent), so its concurrency must be as honest as
 * the server's: nightly 35815707186 showed a completion "saved on this
 * device" that was never stored.
 */
describe("OfflineOutbox — concurrency and honest failure kinds (P04)", () => {
  let store: KeyValueStore;
  let outbox: OfflineOutbox;

  beforeEach(() => {
    store = createMemoryStore();
    outbox = new OfflineOutbox(store);
  });

  /** A fetch whose responses the test releases one by one. */
  function gatedFetch() {
    const pending: Array<(status: number | "network-error") => void> = [];
    const calls: string[] = [];
    const fn = vi.fn(
      (url: string) =>
        new Promise<Response>((resolve, reject) => {
          calls.push(url);
          pending.push((outcome) =>
            outcome === "network-error"
              ? reject(new Error("offline"))
              : resolve({ status: outcome, ok: outcome >= 200 && outcome < 300 } as Response),
          );
        }),
    );
    return { fn: fn as unknown as typeof fetch, calls, release: (o: number | "network-error") => pending.shift()?.(o) };
  }
  const tick = () => new Promise((r) => setTimeout(r, 0));

  it("an op enqueued while a flush is on the network is NOT lost (the old flush overwrote it)", async () => {
    await queueLessonShellCompletion(outbox, "earlier");
    const net = gatedFetch();
    const pass = outbox.flush({ fetchFn: net.fn, apiBase: API });
    await tick();
    await queueLessonShellCompletion(outbox, "finished-while-flushing");
    net.release(200);
    await pass;
    expect((await outbox.list()).map((o) => o.id)).toEqual(["lessonshell-complete:finished-while-flushing"]);
  });

  it("an op removed while a flush is on the network stays removed (confirmed elsewhere)", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    const net = gatedFetch();
    const pass = outbox.flush({ fetchFn: net.fn, apiBase: API });
    await tick();
    // The live completion request confirmed first; the screen drops the intent.
    expect(await outbox.remove("lessonshell-complete:s1")).toBe(true);
    net.release("network-error");
    await pass;
    expect(await outbox.size()).toBe(0);
  });

  it("concurrent flushes share ONE delivery pass (no double send of a completion)", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    const net = gatedFetch();
    const a = outbox.flush({ fetchFn: net.fn, apiBase: API });
    const b = outbox.flush({ fetchFn: net.fn, apiBase: API });
    await tick();
    net.release(200);
    expect(await a).toEqual(await b);
    expect(net.calls).toHaveLength(1);
  });

  it("records HOW delivery failed; only a network failure counts as unreachable", async () => {
    await queueLessonShellCompletion(outbox, "net");
    expect(await outbox.networkFailureCount()).toBe(0); // an untried write-ahead intent is not "offline"
    await outbox.flush({ fetchFn: fakeFetch(["network-error"]).fn, apiBase: API });
    expect((await outbox.list())[0]?.lastFailure).toBe("network");
    expect(await outbox.networkFailureCount()).toBe(1);

    await outbox.flush({ fetchFn: fakeFetch([500]).fn, apiBase: API });
    expect((await outbox.list())[0]?.lastFailure).toBe("server");
    expect(await outbox.networkFailureCount()).toBe(0); // the server answered: reachable

    await outbox.flush({ fetchFn: fakeFetch([404]).fn, apiBase: API });
    expect((await outbox.list())[0]?.lastFailure).toBe("client");
    expect(await outbox.networkFailureCount()).toBe(0);
  });

  it("a 401 (stale token at app start) never dead-letters a finished lesson's completion", async () => {
    await queueLessonShellCompletion(outbox, "s1");
    // Far past maxAttempts of 401s: the replay raced the token refresh.
    for (let i = 0; i < 4; i += 1) {
      const res = await outbox.flush({ fetchFn: fakeFetch([401]).fn, apiBase: API, maxAttempts: 2 });
      expect(res.deadLettered).toBe(0);
    }
    expect(await outbox.deadLetters()).toEqual([]);
    expect((await outbox.list())[0]?.lastFailure).toBe("server");
    // The refreshed token lands it — exactly once.
    const net = fakeFetch([200]);
    expect(await outbox.flush({ fetchFn: net.fn, apiBase: API, authHeader: "Bearer fresh" })).toEqual({
      sent: 1,
      kept: 0,
      deadLettered: 0,
    });
    expect(net.calls).toHaveLength(1);
  });

  it("a finished lesson's queued completion is found again by its owner — and its owner facts never go on the wire", async () => {
    const owner = { learnerId: "L1", tutorSlug: "nova", mode: "lesson" };
    expect(await pendingLessonShellCompletion(outbox, owner)).toBeNull();
    await queueLessonShellCompletion(outbox, "legacy"); // queued by an older build: no owner, never guessed at
    await queueLessonShellCompletion(outbox, "other-tutor", { ...owner, tutorSlug: "sage" });
    await queueLessonShellCompletion(outbox, "other-learner", { ...owner, learnerId: "L2" });
    await queueLessonShellCompletion(outbox, "homework", { ...owner, mode: "homework" });
    await queueLessonShellCompletion(outbox, "s-older", owner);
    await queueLessonShellCompletion(outbox, "s-newest", owner);
    expect(await pendingLessonShellCompletion(outbox, owner)).toBe("s-newest");

    const net = fakeFetch([]);
    await outbox.flush({ fetchFn: net.fn, apiBase: API });
    // Delivered (2xx) → dropped → nothing left to bring back.
    expect(await pendingLessonShellCompletion(outbox, owner)).toBeNull();
    const sent = net.calls.find((c) => c.url.includes("/s-newest/complete"));
    expect(sent?.init.body).toBe("{}");
  });
});
