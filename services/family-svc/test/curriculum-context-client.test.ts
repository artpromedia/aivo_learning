import assert from "node:assert/strict";
import { test } from "node:test";

import { fetchCurriculumContext, resolverAnswered } from "../src/lib/curriculum-context-client.js";

const ANSWERED = { resolutionState: "resolved", degradationReason: null, curriculumSource: "school_curriculum" };
const originalFetch = globalThis.fetch;
const timeoutDescriptor = Object.getOwnPropertyDescriptor(AbortSignal, "timeout");

function stubTimeouts(timeouts: number[]) {
  Object.defineProperty(AbortSignal, "timeout", {
    configurable: true,
    writable: true,
    value: (milliseconds: number) => {
      timeouts.push(milliseconds);
      return new AbortController().signal;
    },
  });
}

function restoreTimeouts() {
  if (timeoutDescriptor) Object.defineProperty(AbortSignal, "timeout", timeoutDescriptor);
}

test("an aborted resolver request is retried once and an answered response is not degraded", async () => {
  const timeouts: number[] = [];
  let calls = 0;
  stubTimeouts(timeouts);
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) throw new DOMException("request aborted", "AbortError");
    return new Response(JSON.stringify(ANSWERED), { status: 200 });
  }) as typeof fetch;

  try {
    const context = await fetchCurriculumContext("learner-1", "math");
    assert.equal(calls, 2);
    assert.deepEqual(context, ANSWERED);
    assert.equal(resolverAnswered(context), true);
    assert.deepEqual(timeouts, [4000, 4000]);
  } finally {
    globalThis.fetch = originalFetch;
    restoreTimeouts();
  }
});

test("a 4xx resolver response is not retried", async () => {
  const timeouts: number[] = [];
  let calls = 0;
  stubTimeouts(timeouts);
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response("not authorized", { status: 403 });
  }) as typeof fetch;

  try {
    assert.equal(await fetchCurriculumContext("learner-1", "math"), null);
    assert.equal(calls, 1);
  } finally {
    globalThis.fetch = originalFetch;
    restoreTimeouts();
  }
});

test("a typed unavailable response is returned without retry", async () => {
  const timeouts: number[] = [];
  let calls = 0;
  const unavailable = { resolutionState: "unavailable", degradationReason: "resolver_unavailable" };
  stubTimeouts(timeouts);
  globalThis.fetch = (async () => {
    calls += 1;
    return new Response(JSON.stringify(unavailable), { status: 200 });
  }) as typeof fetch;

  try {
    const context = await fetchCurriculumContext("learner-1", "math");
    assert.equal(calls, 1);
    assert.deepEqual(context, unavailable);
    assert.equal(resolverAnswered(context), false);
  } finally {
    globalThis.fetch = originalFetch;
    restoreTimeouts();
  }
});

test("both attempts share an eight-second budget and the retry timeout uses remaining time", async (t) => {
  const timeouts: number[] = [];
  const start = new Date("2026-01-01T00:00:00Z").getTime();
  t.mock.timers.enable({ apis: ["Date"], now: new Date(start) });
  let calls = 0;
  stubTimeouts(timeouts);
  globalThis.fetch = (async () => {
    calls += 1;
    if (calls === 1) {
      t.mock.timers.setTime(start + 4500);
      throw new DOMException("request timed out", "TimeoutError");
    }
    return new Response(JSON.stringify(ANSWERED), { status: 200 });
  }) as typeof fetch;

  try {
    const context = await fetchCurriculumContext("learner-1", "math");
    assert.equal(calls, 2);
    assert.deepEqual(context, ANSWERED);
    assert.deepEqual(timeouts, [4000, 3500]);
  } finally {
    globalThis.fetch = originalFetch;
    restoreTimeouts();
    t.mock.timers.reset();
  }
});
