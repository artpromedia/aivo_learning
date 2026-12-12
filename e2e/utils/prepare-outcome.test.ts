import assert from "node:assert/strict";
import { describe, it } from "node:test";
import type { Page, Response } from "@playwright/test";
import {
  PREPARE_ANSWER_TIMEOUT_MS,
  PREPARE_RECONCILE_TIMEOUT_MS,
  generationFailureSummary,
  isAmbiguousWrite,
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
  requestKey = "op-1",
  bodyHeld,
}: {
  method?: string;
  requestKey?: string;
  url?: string;
  status?: number;
  /** The parsed JSON body; `undefined` makes `json()` reject, as it does for a body that is not JSON. */
  body?: unknown;
  headers?: Record<string, string>;
  /** When given, `json()` does not answer until this settles: a body that takes a while to read. */
  bodyHeld?: Promise<void>;
}): Response {
  return {
    url: () => url,
    status: () => status,
    headers: () => headers,
    request: () => ({ method: () => method, headers: () => ({ "idempotency-key": requestKey }) }),
    async json() {
      if (bodyHeld) await bodyHeld;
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
/**
 * Limits no test here reaches in real time. A test about a limit replaces
 * `setTimeout` with node:test's mock and moves the clock itself, so the load
 * on the machine running the tests decides nothing.
 */
const LIMITS = { answerTimeoutMs: 30_000, reconcileTimeoutMs: 60_000 };
/** Lets every promise the helper is waiting on run. `setImmediate` is never mocked here. */
const settled = () => new Promise<void>((resolve) => setImmediate(resolve));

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
    assert.equal(isPrepareExchange(fakeResponse({ method: "POST", url: "not a url" })), false);
  });
});

describe("observePrepare and isPreparing", () => {
  it("reads learning-svc's body as it is, with the correlation header the BFF relays", async () => {
    // The BFF returns the service's status and body unchanged: no wrapper.
    const observed = await observePrepare(fakeResponse({ body: ready("s-1"), headers: { "x-request-id": "req-7" } }));
    assert.equal(observed.authority, "learning-svc");
    assert.equal(observed.envelope?.sessionId, "s-1");
    assert.equal(observed.correlationId, "req-7");
    assert.equal(observed.reconciled, false);
    assert.equal(observed.ambiguousWriteStatus, null);
  });

  it("unwraps the web-local mirror's `{ status, data }` envelope", async () => {
    const observed = await observePrepare(fakeResponse({ url: MIRROR, body: { status: "success", data: ready("s-1") } }));
    assert.equal(observed.authority, "web-local");
    assert.equal(observed.envelope?.status, "ready");
    assert.equal(observed.envelope?.sessionId, "s-1");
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

  it("calls a reconcile read pending only as a 2xx whose body says so, as the stage's client does", async () => {
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 202, body: preparing }))), true);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 200, body: preparing }))), true);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 200, body: ready("s-1") }))), false);
    assert.equal(
      isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 200, body: { status: "expired", operationState: "expired" } }))),
      false,
    );
    // A read that is not 2xx ends the client's loop whatever its body says.
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 503, body: preparing }))), false);
    assert.equal(isPreparing(await observePrepare(fakeResponse({ method: "GET", status: 404, body: preparing }))), false);
  });

  it("calls only a POST answered 504 an ambiguous write", async () => {
    assert.equal(isAmbiguousWrite(await observePrepare(fakeResponse({ status: 504, body: undefined }))), true);
    assert.equal(isAmbiguousWrite(await observePrepare(fakeResponse({ status: 504, body: preparing }))), true);
    assert.equal(isAmbiguousWrite(await observePrepare(fakeResponse({ status: 503, body: undefined }))), false);
    assert.equal(isAmbiguousWrite(await observePrepare(fakeResponse({ status: 502, body: undefined }))), false);
    assert.equal(isAmbiguousWrite(await observePrepare(fakeResponse({ method: "GET", status: 504, body: undefined }))), false);
  });
});

describe("nextPrepareOutcome", () => {
  it("takes a POST answered ready as the outcome and stops listening", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    assert.equal(listenerCount(), 2);
    emit("response", fakeResponse({ body: ready("s-1") }));
    const observed = await outcome;
    assert.equal(observed.envelope?.status, "ready");
    assert.equal(observed.envelope?.sessionId, "s-1");
    assert.equal(observed.reconciled, false);
    assert.equal(observed.pendingAnswers, 0);
    assert.equal(observed.ambiguousWriteStatus, null);
    assert.equal(listenerCount(), 0);
  });

  it("follows a 202 preparing through pending reads to the ready read", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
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
    const outcome = nextPrepareOutcome(page, LIMITS);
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

  const expiry = {
    status: "expired", operationState: "expired", code: "prepare_operation_expired",
    operationKey: "op-1", retryable: true,
  };
  it("follows the stage's same-key restart after a confirmed expiry", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", body: expiry }));
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", body: ready("replacement") }));
    const observed = await outcome;
    assert.equal(observed.envelope?.sessionId, "replacement");
    assert.equal(observed.pendingAnswers, 2);
  });

  it("never credits a different operation after expiry", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ method: "GET", body: expiry }));
    emit("response", fakeResponse({ requestKey: "op-2", body: ready("other") }));
    await assert.rejects(outcome, /changed operation/);
  });

  it("reports a second expiry even if a later request succeeds", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ method: "GET", body: expiry }));
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", body: expiry }));
    emit("response", fakeResponse({ body: ready("late") }));
    assert.equal((await outcome).envelope?.operationState, "expired");
  });

  it("reports an expired operation as the outcome", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit(
      "response",
      fakeResponse({ method: "GET", status: 200, body: { status: "expired", operationState: "expired", code: "prepare_operation_expired" } }),
    );
    const observed = await outcome;
    assert.equal(observed.envelope?.operationState, "expired");
    assert.equal(observed.reconciled, true);
  });

  it("takes a reconcile read that is not 2xx as the outcome even when its body says pending", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 503, body: preparing }));
    const observed = await outcome;
    assert.equal(observed.httpStatus, 503);
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 1);
  });

  it("follows a POST answered 504 to the stage's reconcile read", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ status: 504, body: undefined }));
    await settled();
    assert.equal(listenerCount(), 2, "a 504 POST is not the outcome: the stage goes on to read it");
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-504") }));
    const observed = await outcome;
    assert.equal(observed.httpStatus, 200);
    assert.equal(observed.envelope?.sessionId, "s-504");
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 1);
    assert.equal(observed.ambiguousWriteStatus, 504);
    assert.equal(listenerCount(), 0);
  });

  it("reports the read that found no operation after a POST answered 504, and says the 504 came first", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ status: 504, body: undefined }));
    emit(
      "response",
      fakeResponse({ method: "GET", status: 404, body: { code: "prepare_operation_not_found", operationState: "not_found" } }),
    );
    const observed = await outcome;
    assert.equal(observed.httpStatus, 404);
    assert.equal(observed.envelope?.operationState, "not_found");
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 0);
    assert.equal(observed.ambiguousWriteStatus, 504);
  });

  it("gives a POST answered 504 the reconcile limit, and names the 504 when no read reaches an outcome", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, { answerTimeoutMs: 30, reconcileTimeoutMs: 80 });
    emit("response", fakeResponse({ status: 504, body: undefined, headers: { "x-request-id": "req-504" } }));
    await settled();
    t.mock.timers.tick(79);
    await settled();
    assert.equal(listenerCount(), 2, "past the answer limit, inside the reconcile limit");
    t.mock.timers.tick(1);
    await assert.rejects(
      outcome,
      /\(learning-svc\) was answered HTTP 504 and reached no outcome within 80 ms: 0 answer\(s\) said it was still running \(correlation req-504\)/,
    );
    assert.equal(listenerCount(), 0);
  });

  it("counts reconcile reads with no observed POST answer the same way", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing }));
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-3") }));
    const observed = await outcome;
    assert.equal(observed.envelope?.sessionId, "s-3");
    assert.equal(observed.reconciled, true);
    assert.equal(observed.pendingAnswers, 1);
  });

  it("ignores every response that is not a prepare exchange", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ url: "https://staging.example.invalid/api/learn/focus/browser-session", body: ready("wrong") }));
    emit("response", fakeResponse({ method: "PUT", body: ready("wrong") }));
    emit("response", fakeResponse({ body: ready("s-4") }));
    assert.equal((await outcome).envelope?.sessionId, "s-4");
  });

  it("keeps arrival order when an earlier body takes longer to read than a later one", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    let release!: () => void;
    const bodyHeld = new Promise<void>((resolve) => (release = resolve));
    emit("response", fakeResponse({ status: 202, body: preparing, bodyHeld }));
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-5") }));
    await settled();
    assert.equal(listenerCount(), 2, "the ready read waits its turn behind the body still being read");
    release();
    const observed = await outcome;
    assert.equal(observed.envelope?.sessionId, "s-5");
    // Read out of order, the ready read would have settled first with no pending answer counted.
    assert.equal(observed.pendingAnswers, 1);
  });

  it("gives a preparing answer the reconcile limit in place of the answer limit", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, { answerTimeoutMs: 30, reconcileTimeoutMs: 400 });
    emit("response", fakeResponse({ status: 202, body: preparing }));
    await settled();
    t.mock.timers.tick(90);
    await settled();
    assert.equal(listenerCount(), 2, "three times the answer limit has passed and the helper still listens");
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("s-6") }));
    assert.equal((await outcome).envelope?.sessionId, "s-6");
  });

  it("does not let later pending reads extend the reconcile limit", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, { answerTimeoutMs: 30, reconcileTimeoutMs: 80 });
    emit("response", fakeResponse({ status: 202, body: preparing, headers: { "x-request-id": "req-first" } }));
    await settled();
    t.mock.timers.tick(50);
    emit("response", fakeResponse({ method: "GET", status: 202, body: preparing, headers: { "x-request-id": "req-last" } }));
    await settled();
    t.mock.timers.tick(29);
    await settled();
    assert.equal(listenerCount(), 2, "79 ms after the first answer the limit has not ended");
    // 80 ms after the first answer. A limit restarted by the second answer would run to 130 ms.
    t.mock.timers.tick(1);
    await settled();
    assert.equal(listenerCount(), 0, "the limit runs from the first `preparing` answer, not from the latest");
    await assert.rejects(
      outcome,
      /answered `preparing` and reached no outcome within 80 ms: 2 answer\(s\) said it was still running \(correlation req-last\)/,
    );
    // Nothing listens any more, so a ready read after the limit changes nothing.
    emit("response", fakeResponse({ method: "GET", status: 200, body: ready("too-late") }));
  });

  it("rejects when no prepare answer arrives at all", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { page, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, { answerTimeoutMs: 40, reconcileTimeoutMs: 200 });
    t.mock.timers.tick(39);
    await settled();
    assert.equal(listenerCount(), 2);
    t.mock.timers.tick(1);
    await assert.rejects(outcome, /went unanswered for 40 ms/);
    assert.equal(listenerCount(), 0);
  });

  it("rejects when the page closes first", async () => {
    const { page, emit, listenerCount } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ status: 202, body: preparing }));
    emit("close");
    await assert.rejects(outcome, /the page closed before the stage's lesson-shell prepare reached an outcome/);
    assert.equal(listenerCount(), 0);
  });

  it("ignores answers that arrive after the outcome", async () => {
    const { page, emit } = fakePage();
    const outcome = nextPrepareOutcome(page, LIMITS);
    emit("response", fakeResponse({ body: ready("s-7") }));
    emit("response", fakeResponse({ body: ready("later") }));
    assert.equal((await outcome).envelope?.sessionId, "s-7");
  });

  it("leaves no unhandled rejection when the caller never awaits it", async (t) => {
    t.mock.timers.enable({ apis: ["setTimeout"] });
    const { page, listenerCount } = fakePage();
    const unhandled: unknown[] = [];
    const onUnhandled = (reason: unknown) => unhandled.push(reason);
    process.on("unhandledRejection", onUnhandled);
    try {
      void nextPrepareOutcome(page, { answerTimeoutMs: 10, reconcileTimeoutMs: 10 });
      t.mock.timers.tick(10);
      // Node reports an unhandled rejection once the microtask queue has drained; two turns of the loop cover that.
      await settled();
      await settled();
    } finally {
      process.off("unhandledRejection", onUnhandled);
    }
    assert.equal(listenerCount(), 0, "the helper did reject");
    assert.deepEqual(unhandled, []);
  });
});

describe("generationFailureSummary", () => {
  it("prints the stage and first refused path of a schema_invalid refusal", () => {
    assert.equal(
      generationFailureSummary({ reason: "schema_invalid", generationFailure: { stage: "activity", path: "step:s2.activity.content" } }),
      "stage=activity@step:s2.activity.content",
    );
    assert.equal(generationFailureSummary({ generationFailure: { stage: "schema", path: null } }), "stage=schema");
  });

  it("prints the failed gates of a grounding_gate_failed refusal", () => {
    assert.equal(
      generationFailureSummary({ generationFailure: { gates: ["objective-alignment", "reading-demand"] } }),
      "generationGates=objective-alignment,reading-demand",
    );
  });

  it("prints nothing that is not a code, and nothing when the body names nothing", () => {
    assert.equal(generationFailureSummary({ generationFailure: { stage: "schema", path: "steps.3.Two shirts cost 16 dollars" } }), "stage=schema");
    assert.equal(generationFailureSummary({ generationFailure: { stage: "a b", gates: ["fine", { x: 1 }, "not fine"] } }), "generationGates=fine");
    assert.equal(generationFailureSummary({ generationFailure: {} }), null);
    assert.equal(generationFailureSummary({ reason: "schema_invalid" }), null);
    assert.equal(generationFailureSummary(null), null);
  });

  it("names the responsible-AI rules of a safety_denied refusal, codes only", () => {
    assert.equal(
      generationFailureSummary({ reason: "safety_denied", generationFailure: { safety: ["age_inappropriate_content", "a sentence", 3] } }),
      "safety=age_inappropriate_content",
    );
    assert.equal(
      generationFailureSummary({ generationFailure: { safety: Array.from({ length: 12 }, (_, i) => `rule_${i}`) } }),
      `safety=${Array.from({ length: 8 }, (_, i) => `rule_${i}`).join(",")}`,
    );
  });
});
