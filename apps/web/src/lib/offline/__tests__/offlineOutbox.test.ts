/**
 * Offline outbox tests (I1). Exercises the durable/idempotent/ordered/self-
 * healing guarantees against an in-memory store + a programmable fake fetch —
 * no device, no native modules.
 */
import { beforeEach, describe, expect, it, vi } from "vitest";
import { createMemoryStore, type KeyValueStore } from "../storage";
import {
  OfflineOutbox,
  PENDING_COMPLETION_MAX_AGE_MS,
  pendingLessonShellCompletion,
  queueExplainerEvent,
  queueLessonShellTeachingEvent,
  queueMasteryUpdate,
  queueLessonShellCompletion,
  setAsideLessonShellCompletion,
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

  it("replays the exact completion body and idempotency key after restart", async () => {
    await queueLessonShellCompletion(outbox, "s1", { learnerId: "learner-a", tutorSlug: "nova", mode: "lesson" });
    const first = fakeFetch(["network-error"]);
    await outbox.flush({ fetchFn: first.fn, apiBase: API, authHeader: "Bearer first" });

    const restarted = new OfflineOutbox(store);
    const retry = fakeFetch([200]);
    await restarted.flush({ fetchFn: retry.fn, apiBase: API, authHeader: "Bearer second" });

    expect(retry.calls[0].init.body).toBe(first.calls[0].init.body);
    expect((retry.calls[0].init.headers as Record<string, string>)["Idempotency-Key"])
      .toBe((first.calls[0].init.headers as Record<string, string>)["Idempotency-Key"]);
    expect(retry.calls[0].init.body).toBe("{}");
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

  it("sets a quarantined versioned completion aside without sending it", async () => {
    await outbox.enqueue({
      id: "lessonshell-complete:quarantined",
      kind: "lessonshell.complete",
      endpoint: "/api/learning/lesson-shell/quarantined/complete",
      method: "POST",
      body: { sessionId: "quarantined" },
      context: { contentVersion: "cv-quarantined" },
    });
    const fetcher = fakeFetch([]);
    const revalidate = vi.fn(async (versions: string[]) => {
      expect(versions).toEqual(["cv-quarantined"]);
      return new Map([["cv-quarantined", { status: "quarantined" as const, incidentId: "incident-1" }]]);
    });

    await outbox.flush({ fetchFn: fetcher.fn, apiBase: API, revalidate });

    expect(fetcher.calls).toHaveLength(0);
    expect(await outbox.list()).toEqual([]);
    expect(await outbox.setAsideOperations()).toMatchObject([
      { id: "lessonshell-complete:quarantined", reason: "content_quarantined", incidentId: "incident-1" },
    ]);
  });

  it("sets a quarantined versioned completion aside when the answer has no incident id", async () => {
    await outbox.enqueue({
      id: "lessonshell-complete:quarantined-without-incident",
      kind: "lessonshell.complete",
      endpoint: "/api/learning/lesson-shell/quarantined/complete",
      method: "POST",
      body: { sessionId: "quarantined" },
      context: { contentVersion: "cv-quarantined-no-incident" },
    });
    const fetcher = fakeFetch([]);

    await outbox.flush({
      fetchFn: fetcher.fn,
      apiBase: API,
      revalidate: async () => new Map([
        ["cv-quarantined-no-incident", { status: "quarantined" as const }],
      ]),
    });

    expect(fetcher.calls).toHaveLength(0);
    expect(await outbox.list()).toEqual([]);
    const [setAside] = await outbox.setAsideOperations();
    expect(setAside).toMatchObject({
      id: "lessonshell-complete:quarantined-without-incident",
      reason: "content_quarantined",
    });
    expect(setAside).not.toHaveProperty("incidentId");
  });

  it("timestamps quarantined set-aside operations with the flush clock", async () => {
    await outbox.enqueue({
      id: "lessonshell-complete:flush-clock",
      kind: "lessonshell.complete",
      endpoint: "/api/learning/lesson-shell/flush-clock/complete",
      method: "POST",
      body: {},
      context: { contentVersion: "cv-flush-clock" },
    });

    await outbox.flush({
      fetchFn: fakeFetch([]).fn,
      apiBase: API,
      now: () => 1_789_012_345,
      revalidate: async () =>
        new Map([["cv-flush-clock", { status: "quarantined" as const, incidentId: "incident-clock" }]]),
    });

    expect(await outbox.setAsideOperations()).toMatchObject([
      { id: "lessonshell-complete:flush-clock", setAsideAt: 1_789_012_345 },
    ]);
  });

  it("fails closed for versioned ops without blocking legacy completions", async () => {
    await outbox.enqueue({
      id: "lessonshell-complete:versioned",
      kind: "lessonshell.complete",
      endpoint: "/api/learning/lesson-shell/versioned/complete",
      method: "POST",
      body: {},
      context: { contentVersion: "cv-1" },
    });
    await queueLessonShellCompletion(outbox, "legacy");
    const fetcher = fakeFetch([200]);
    const revalidate = vi.fn(async () => {
      throw new Error("service unavailable");
    });

    const result = await outbox.flush({ fetchFn: fetcher.fn, apiBase: API, revalidate });

    expect(result.sent).toBe(1);
    expect(fetcher.calls).toHaveLength(1);
    expect(fetcher.calls[0].url).toContain("/lesson-shell/legacy/");
    expect(await outbox.list()).toMatchObject([
      { id: "lessonshell-complete:versioned", attempts: 0 },
    ]);
    expect(revalidate).toHaveBeenCalledTimes(1);
  });

  it("revalidates all versioned completions once per flush", async () => {
    for (const version of ["cv-1", "cv-2"]) {
      await outbox.enqueue({
        id: `lessonshell-complete:${version}`,
        kind: "lessonshell.complete",
        endpoint: `/api/learning/lesson-shell/${version}/complete`,
        method: "POST",
        body: {},
        context: { contentVersion: version },
      });
    }
    const fetcher = fakeFetch([200, 200]);
    const revalidate = vi.fn(async (versions: string[]) =>
      new Map(versions.map((version) => [version, { status: "serving" as const }])),
    );

    await outbox.flush({ fetchFn: fetcher.fn, apiBase: API, revalidate });

    expect(revalidate).toHaveBeenCalledTimes(1);
    expect(revalidate).toHaveBeenCalledWith(["cv-1", "cv-2"]);
    expect(fetcher.calls).toHaveLength(2);
  });

  it("fails closed when revalidation omits a queued content version", async () => {
    await outbox.enqueue({
      id: "lessonshell-complete:unanswered",
      kind: "lessonshell.complete",
      endpoint: "/api/learning/lesson-shell/unanswered/complete",
      method: "POST",
      body: {},
      context: { contentVersion: "cv-missing" },
    });
    const fetcher = fakeFetch([]);
    const result = await outbox.flush({
      fetchFn: fetcher.fn,
      apiBase: API,
      revalidate: async () => new Map(),
    });

    expect(result.sent).toBe(0);
    expect(fetcher.calls).toHaveLength(0);
    expect(await outbox.list()).toMatchObject([{ id: "lessonshell-complete:unanswered", attempts: 0 }]);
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

/**
 * P04 review round — a completion the SERVER keeps refusing must not wedge
 * the device: probe of the previous build (real OfflineOutbox, memory store,
 * /complete → 500, everything else 200): after 50 flushes the queue was
 * [lessonshell.complete attempts=50, explainer.event attempts=0], zero dead
 * letters, zero non-completion requests ever sent.
 */
describe("OfflineOutbox — a completion the server keeps refusing never wedges the queue (P04)", () => {
  let store: KeyValueStore;
  let outbox: OfflineOutbox;
  const owner = { learnerId: "L1", tutorSlug: "nova", mode: "lesson" };

  beforeEach(() => {
    store = createMemoryStore();
    outbox = new OfflineOutbox(store);
  });

  /** /complete answers `completeStatus`; every other endpoint 200. */
  function serverFailingCompletion(completeStatus: number | "network-error") {
    const calls: string[] = [];
    const fn = vi.fn(async (url: string) => {
      calls.push(url);
      if (url.includes("/complete")) {
        if (completeStatus === "network-error") throw new Error("offline");
        return { status: completeStatus, ok: false } as Response;
      }
      return { status: 200, ok: true } as Response;
    });
    return { fn: fn as unknown as typeof fetch, calls };
  }

  it("a persistent 5xx completion is PARKED after maxServerAttempts and later ops are delivered", async () => {
    await queueLessonShellCompletion(outbox, "sess-A", owner);
    await queueExplainerEvent(outbox, "sess-A", { eventType: "explainer_offered", explainerId: "x1", payload: {}, clientEventId: "ce-1" });
    const net = serverFailingCompletion(500);
    for (let i = 0; i < 50; i++) await outbox.flush({ fetchFn: net.fn, apiBase: API });

    expect(await outbox.list(), "nothing left blocking the queue").toEqual([]);
    const dlq = await outbox.deadLetters();
    expect(dlq.map((d) => d.id)).toEqual(["lessonshell-complete:sess-A"]);
    expect(dlq[0]!.serverFailures).toBe(8);
    expect(dlq[0]!.error).toMatch(/^HTTP 500 \(parked/);
    expect(net.calls.filter((u) => u.includes("/complete"))).toHaveLength(8);
    expect(net.calls.filter((u) => u.includes("/explainer/events")), "the later op got through").toHaveLength(1);
    // A parked completion is no longer brought back to the tutor's screen.
    expect(await pendingLessonShellCompletion(outbox, owner)).toBeNull();
  });

  it("the tutor screen stops re-entering a completion the server already refused 3 times (it keeps replaying until parked)", async () => {
    await queueLessonShellCompletion(outbox, "sess-A", owner);
    const net = serverFailingCompletion(503);
    for (let i = 0; i < 2; i++) await outbox.flush({ fetchFn: net.fn, apiBase: API });
    expect(await pendingLessonShellCompletion(outbox, owner)).toBe("sess-A");
    await outbox.flush({ fetchFn: net.fn, apiBase: API });
    expect(await pendingLessonShellCompletion(outbox, owner)).toBeNull();
    expect(await outbox.size(), "still queued: the background replay continues").toBe(1);
  });

  it("network failures and 401s NEVER park an op (offline for days is normal; a stale token is not the op's fault)", async () => {
    await queueLessonShellCompletion(outbox, "sess-A", owner);
    for (let i = 0; i < 30; i++) await outbox.flush({ fetchFn: serverFailingCompletion("network-error").fn, apiBase: API });
    for (let i = 0; i < 30; i++) await outbox.flush({ fetchFn: serverFailingCompletion(401).fn, apiBase: API });
    expect(await outbox.deadLetters()).toEqual([]);
    expect((await outbox.list())[0]?.serverFailures ?? 0).toBe(0);
  });

  it("an op set aside by the learner is not brought back — and still replays", async () => {
    await queueLessonShellCompletion(outbox, "sess-A", owner);
    expect(await setAsideLessonShellCompletion(outbox, "sess-A")).toBe(true);
    expect(await pendingLessonShellCompletion(outbox, owner)).toBeNull();
    const net = fakeFetch([200]);
    await outbox.flush({ fetchFn: net.fn, apiBase: API });
    expect(net.calls).toHaveLength(1);
    expect(await outbox.size()).toBe(0);
  });

  it("an intent older than the bound is not brought back", async () => {
    await outbox.enqueue({
      id: "lessonshell-complete:old",
      kind: "lessonshell.complete",
      endpoint: "/api/bff/learning/api/learning/lesson-shell/old/complete",
      method: "POST",
      body: {},
      context: { sessionId: "old", ...owner },
      queuedAt: Date.now() - PENDING_COMPLETION_MAX_AGE_MS - 1,
    });
    expect(await pendingLessonShellCompletion(outbox, owner)).toBeNull();
  });
});

/**
 * P04 review round — the durable stores persist for real now (SecureStore
 * keys fixed), so a queue left behind by one account must never replay
 * under another account's bearer (the iOS Keychain survives Maestro's
 * clearState; a shared family device switches accounts).
 */
describe("OfflineOutbox — owner-scoped replay (P04)", () => {
  it("stamps the enqueuing account and replays an op ONLY under that account", async () => {
    const store = createMemoryStore();
    let account: string | null = "learner-alpha";
    const outbox = new OfflineOutbox(store, undefined, undefined, { accountScope: () => account });
    await queueLessonShellCompletion(outbox, "sess-alpha", { learnerId: "alpha", tutorSlug: "nova", mode: "lesson" });
    expect((await outbox.list())[0]!.context?.accountId).toBe("learner-alpha");

    // A different account signs in on the same device.
    account = "parent-beta";
    await queueMasteryUpdate(outbox, { learnerId: "beta", skill: "phonics", level: 2, observationId: "o1" });
    const asBeta = fakeFetch([200, 200]);
    const res = await outbox.flush({ fetchFn: asBeta.fn, apiBase: API, authHeader: "Bearer beta", accountId: "parent-beta" });
    expect(res.sent).toBe(1);
    expect(asBeta.calls.map((c) => c.url), "alpha's completion never travels with beta's token").toEqual([
      `${API}/api/learning/learners/beta/mastery`,
    ]);
    expect((await outbox.list()).map((o) => o.id)).toEqual(["lessonshell-complete:sess-alpha"]);

    // Signed out: nothing is sent at all.
    const signedOut = fakeFetch([200]);
    await outbox.flush({ fetchFn: signedOut.fn, apiBase: API, accountId: null });
    expect(signedOut.calls).toHaveLength(0);

    // alpha returns: its completion replays under its own credential.
    const asAlpha = fakeFetch([200]);
    await outbox.flush({ fetchFn: asAlpha.fn, apiBase: API, authHeader: "Bearer alpha", accountId: "learner-alpha" });
    expect(asAlpha.calls.map((c) => c.url)).toEqual([`${API}/api/bff/learning/api/learning/lesson-shell/sess-alpha/complete`]);
    expect(await outbox.size()).toBe(0);
  });

  it("sign-out purge drops the signing-out account's queued and parked ops (and unowned ones), never another account's", async () => {
    const store = createMemoryStore();
    let account: string | null = "a";
    const outbox = new OfflineOutbox(store, undefined, undefined, { accountScope: () => account });
    await queueLessonShellCompletion(outbox, "sess-a1");
    await queueLessonShellCompletion(outbox, "sess-a2");
    // Park sess-a1 (the server kept refusing it) so the DLQ holds a's data too.
    const fail = vi.fn(async () => ({ status: 500, ok: false }) as Response) as unknown as typeof fetch;
    for (let i = 0; i < 8; i++) await outbox.flush({ fetchFn: fail, apiBase: API, accountId: "a", maxServerAttempts: 8 });
    expect((await outbox.deadLetters()).map((d) => d.id)).toContain("lessonshell-complete:sess-a1");
    account = null;
    await queueLessonShellCompletion(outbox, "unowned");
    account = "b";
    await queueLessonShellCompletion(outbox, "sess-b");

    expect(await outbox.purgeAccount("a")).toBe(3);
    expect((await outbox.list()).map((o) => o.id)).toEqual(["lessonshell-complete:sess-b"]);
    expect(await outbox.deadLetters()).toEqual([]);
  });

  it("another account's op never blocks the current account's queue", async () => {
    const store = createMemoryStore();
    let account: string | null = "a";
    const outbox = new OfflineOutbox(store, undefined, undefined, { accountScope: () => account });
    await queueLessonShellCompletion(outbox, "sess-a");
    account = "b";
    await queueLessonShellCompletion(outbox, "sess-b");
    const net = fakeFetch([200]);
    const res = await outbox.flush({ fetchFn: net.fn, apiBase: API, accountId: "b" });
    expect(res).toEqual({ sent: 1, kept: 1, deadLettered: 0 });
  });
});

describe("queueLessonShellTeachingEvent", () => {
  it("replays a teaching event to the live /event route once, keyed by its clientEventId", async () => {
    const outbox = new OfflineOutbox(createMemoryStore());
    const body = { eventType: "teaching_cursor", stepId: "t1", payload: { segmentId: "seg", stage: "guided", beat: 0 }, clientEventId: "ce-9" };
    await queueLessonShellTeachingEvent(outbox, "sess-A", body);
    await queueLessonShellTeachingEvent(outbox, "sess-A", body);
    expect(await outbox.list()).toHaveLength(1);
    const net = fakeFetch([200]);
    await outbox.flush({ fetchFn: net.fn, apiBase: API });
    expect(net.calls).toHaveLength(1);
    expect(net.calls[0]!.url).toBe(`${API}/api/bff/learning/api/learning/lesson-shell/sess-A/event`);
    expect(JSON.parse(String(net.calls[0]!.init.body))).toEqual(body);
    expect(await outbox.list()).toEqual([]);
  });
});
