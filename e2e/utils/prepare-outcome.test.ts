import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Page, Response } from "@playwright/test";
import {
  PREPARE_ANSWER_TIMEOUT_MS,
  PREPARE_RECONCILE_TIMEOUT_MS,
  isPrepareExchange,
  isPreparing,
  nextPrepareOutcome,
  observePrepare,
} from "./prepare-outcome.ts";

const BFF = "https://staging.example.invalid/api/bff/learning/api/learning/lesson-shell/prepare";
const MIRROR = "https://staging.example.invalid/api/lesson-shell/prepare";

/** A browser-free stand-in for the few Response calls the helper makes. */
function fakeResponse({
  method = "POST",
  url = BFF,
  status = 200,
  body,
  headers = {},
  bodyDelayMs = 0,
}: {
  method?: string;
  url?: string;
  status?: number;
  /** The parsed JSON body; `undefined` makes `json()` reject, as it does for a body that is not JSON. */
  body?: unknown;
  headers?: Record<string, string>;
  bodyDelayMs?: number;
}): Response {
  return {
    url: () => url,
    status: () => status,
    headers: () => headers,
    request: () => ({ method: () => method }),
    async json() {
      if (bodyDelayMs > 0) await new Promise((resolve) => setTimeout(resolve, bodyDelayMs));
      if (body === undefined) throw new Error("response.json: not JSON");
      return body;
    },
  } as unknown as Response;
}

/** A page that only knows `on`, `off` and how to deliver an event to its listeners. */
function fakePage() {
  const listeners = new Map<string, Set<(payload?: unknown) => void>>();
  const page = {
    on(event: string, listener: (payload?: unknown) => void) {
      if (!listeners.has(event)) listeners.set(event, new Set());
      listeners.get(event)!.add(listener);
      return page;
    },
    off(event: string, listener: (payload?: unknown) => void) {
      listeners.get(event)?.delete(listener);
      return page;
    },
  };
  return {
    page: page as unknown as Page,
    emit(event: "response" | "close", payload?: unknown) {
      for (const listener of [...(listeners.get(event) ?? [])]) listener(payload);
    },
    listenerCount: () => [...listeners.values()].reduce((total, set) => total + set.size, 0),
  };
}

const ready = (sessionId: string) => ({ status: "ready", operationState: "ready", sessionId, replayed: true });
const preparing = { status: "preparing", operationState: "pending", operationKey: "op-1", retryAfterMs: 2000 };
const SHORT = { answerTimeoutMs: 40, reconcileTimeoutMs: 200 };
const tick = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));

/**
 * The helper's deadline timers are unref'ed, so on their own they do not keep
 * this process alive; a test that waits for one holds the event loop open here.
 */
async function whileAlive<T>(work: () => Promise<T>): Promise<T> {
  const keepAlive = setTimeout(() => undefined, 5_000);
  try {
    return await work();
  } finally {
    clearTimeout(keepAlive);
  }
}

describe("the documented budgets", () => {
  it("cover the stage client's own write and reconcile limits", () => {
    // PREPARE_WRITE_TIMEOUT_MS is 45 s and PREPARE_RECONCILE_BUDGET_MS is 120 s in apps/web/src/lib/api/lesson-shell.ts.
    assert.ok(PREPARE_ANSWER_TIMEOUT_MS >= 45_000);
    assert.ok(PREPARE_RECONCILE_TIMEOUT_MS >= 120_000);
  });
});

describe("isPrepareExchange", () => {
  it("matches the prepare POST and its reconcile GET on both authorities, and nothing else", () => {
    assert.equal(isPrepareExchange(fakeResponse({ method: "POST", url: BFF })), true);
    assert.equal(isPrepareExchange(fakeResponse({ method: "GET", url: `${BFF}?learnerId=l1&tutorSlug=nova` })), true);
    assert.equal(isPrepareExchange(fakeResponse({ method: "POST", url: MIRROR })), true);
    assert.equal(isPrepareExchange(fakeResponse({ method: "OPTIONS", url: BFF })), false);
    assert.equal(isPrepareExchange(fakeResponse({ method: "POST", url: `${BFF}/extra` })), false);
    assert.equal(isPrepareExchange(fakeResponse({ method: "POST", url: "https://staging.example.invalid/toString" })), false);
    assert.equal(isPrepareExchange(fakeResponse({ method: "POST", url: "not a url" })), false);
  });
});

describe("observePrepare and isPreparing", () => {
  it("unwraps the BFF's data envelope and reads the correlation header", async () => {
    const observed = await observePrepare(
      fakeResponse({ body: { status: "success", data: ready("s-1") }, headers: { "x-request-id": "req-7" } }),
    );
    assert.equal(observed.authority, "learning-svc");
    assert.equal(observed.envelope?.sessionId, "s-1");
    assert.equal(observed.correlationId, "req-7");
    assert.equal(observed.reconciled, false);
  });

  it("keeps a body that is not JSON as a missing envelope", async () => {
    const observed = await observePrepare(fakeResponse({ status: 502, body: undefined, url: MIRROR }));
    assert.equal(observed.authority, "web-local");
    assert.equal(observed.envelope, null);
    assert.equal(isPreparing(observed), false);
  });

  it("calls a POST pending only as HTTP 202 whose body says so, as the stage's client does", async () => {
    assert.equal(isPreparing(await observePrepare(fakeResponse({ status: 202, body: preparing }))), true);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ status: 202, body: { operationState: "pending" } }))), true);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ status: 202, body: ready("s-1") }))), false);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ status: 200, body: preparing }))), false);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ status: 202, body: undefined }))), false);
  });

  it("calls a reconcile read pending whenever its body says so", async () => {
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 202, body: preparing }))), true);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 200, body: preparing }))), true);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 200, body: ready("s-1") }))), false);
    assert.equal(
      isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 200, body: { status: "expired", operationState: "expired" } }))),
      false,
    );
  });
});

describe("nextPrepareOutcome", () => {
  it("takes a POST answered ready as the outcome and stops listening", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    assert.equal(listenerCount(), 2);
    emit("response", fakeResponse({ body: ready("s-1") }));
    const observed = await outcome;
    assert.equal(observed.envelope?.status, "ready");
    assert.equal(observed.envelope?.sessionId, "s-1");
    assert.equal(observed.reconciled, false);
    assert.equal(observed.pendingAnswers, 0);
    assert.equal(listenerCount(), 0);
  });

  it("follows a 202 preparing through pending reads to the ready read", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-2"), headers: { "x-request-id": "req-9" } }));
    const observed = await outcome;
    assert.equal(observed.httpStatus, 200);
    assert.equal(observed.envelope?.sessionId, "s-2");
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 3);
    assert.equal(observed.correlationId, "req-9");
  });

  it("reports a refusal that arrives on a reconcile read, with its HTTP status and code", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit(
      "response",
      fakeResponse({
        method: "GET",
        status: 503,
        body: { error: "lesson_gate_failed", code: "lesson_gate_failed", operationState: "refused", failedGates: ["ws9_review"] },
      }),
    );
    const observed = await outcome;
    assert.equal(observed.httpStatus, 503);
    assert.equal(observed.envelope?.code, "lesson_gate_failed");
    assert.equal(observed.envelope?.operationState, "refused");
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 1);
  });

  it("reports an expired operation as the outcome", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit(
      "response",
      fakeResponse({ method: "GET", status: 200, body: { status: "expired", operationState: "expired", code: "prepare_operation_expired" } }),
    );
    const observed = await outcome;
    assert.equal(observed.envelope?.operationState, "expired");
    assert.equal(observed.reconciled, true);
  });

  it("counts reconcile reads with no observed POST answer the same way", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-3") }));
    const observed = await outcome;
    assert.equal(observed.envelope?.sessionId, "s-3");
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 1);
  });

  it("ignores every response that is not a prepare exchange", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ url: "https://staging.example.invalid/api/learn/focus/browser-session", body: ready("wrong") }));
    emit("response", fakeResponse({ method: "PUT", body: ready("wrong") }));
    emit("response", fakeResponse({ body: ready("s-4") }));
    assert.equal((await outcome).envelope?.sessionId, "s-4");
  });

  it("keeps arrival order when an earlier body takes longer to read than a later one", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ status: 202, body: preparing, bodyDelayMs: 20 }));
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-5") }));
    const observed = await outcome;
    assert.equal(observed.envelope?.sessionId, "s-5");
    // Read out of order, the ready read would have settled first with no pending answer counted.
    assert.equal(observed.pendingAnswers, 1);
  });

  it("gives a preparing answer the reconcile limit in place of the answer limit", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, { answerTimeoutMs: 30, reconcileTimeoutMs: 400 });
    emit("response", fakeResponse({ status: 202, body: preparing }));
    await tick(90);
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-6") }));
    assert.equal((await outcome).envelope?.sessionId, "s-6");
  });

  it("does not let later pending reads extend the reconcile limit", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, { answerTimeoutMs: 30, reconcileTimeoutMs: 80 });
    emit("response", fakeResponse({ status: 202, body: preparing, headers: { "x-request-id": "req-first" } }));
    await tick(50);
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing, headers: { "x-request-id": "req-last" } }));
    // Due at 105 ms: after the limit that runs from the first answer (80 ms), before one restarted by the second
    // (130 ms). Timers fire in due order, so a slow runner cannot turn this ready read into the outcome.
    const lateReady = tick(55).then(() => emit("response", fakeResponse({ method: "GET", status: 200, body: ready("too-late") })));
    await assert.rejects(
      outcome,
      /answered `preparing` and reached no outcome within 80 ms: 2 answer\(s\) said it was still running \(correlation req-last\)/,
    );
    await lateReady;
    assert.equal(listenerCount(), 0);
  });

  it("rejects when no prepare answer arrives at all", async () => {
    const { page, listenerCount } = fakePage();
    await whileAlive(() => assert.rejects(nextPrepareOutcome(page, SHORT), /went unanswered for 40 ms/));
    assert.equal(listenerCount(), 0);
  });

  it("rejects when the page closes first", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("close");
    await assert.rejects(outcome, /the page closed before the stage's lesson-shell prepare reached an outcome/);
    assert.equal(listenerCount(), 0);
  });

  it("ignores answers that arrive after the outcome", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, SHORT);
    emit("response", fakeResponse({ body: ready("s-7") }));
    emit("response", fakeResponse({ body: ready("later") }));
    assert.equal((await outcome).envelope?.sessionId, "s-7");
  });

  it("leaves no unhandled rejection when the caller never awaits it", async () => {
    const { page } = fakePage();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      void nextPrepareOutcome(page, { answerTimeoutMs: 10, reconcileTimeoutMs: 10 });
      await tick(40);
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
    assert.deepEqual(unhandled, []);
  });
});
