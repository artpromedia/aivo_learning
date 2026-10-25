/**
 * F02 on React Native: Hermes has no `AbortSignal.any`, so the shared API
 * layer's deadline must fall back to a hand-forwarded AbortController and a
 * stalled request must still settle as a timeout rather than hang.
 */
import assert from "node:assert/strict";
import { test } from "node:test";
import { deadlineSignal, fetchWithDeadline } from "../../../web/src/lib/api/wire/timeout.ts";

function withoutAbortSignalAny<T>(run: () => Promise<T>): Promise<T> {
  const holder = AbortSignal as unknown as { any?: unknown };
  const original = holder.any;
  holder.any = undefined;
  return run().finally(() => {
    holder.any = original;
  });
}

function stalledFetch(calls: { n: number }) {
  return (_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      calls.n += 1;
      init?.signal?.addEventListener("abort", () => reject(new Error("aborted")), { once: true });
    });
}

test("deadline fires without AbortSignal.any", async () => {
  await withoutAbortSignalAny(async () => {
    const caller = new AbortController();
    const d = deadlineSignal(20, caller.signal);
    await new Promise((r) => setTimeout(r, 40));
    assert.equal(d.signal.aborted, true);
    assert.equal(d.timedOut(), true);
    d.clear();
  });
});

test("a caller abort is forwarded without AbortSignal.any and is not a timeout", async () => {
  await withoutAbortSignalAny(async () => {
    const caller = new AbortController();
    const d = deadlineSignal(10_000, caller.signal);
    caller.abort();
    assert.equal(d.signal.aborted, true);
    assert.equal(d.timedOut(), false);
    d.clear();
  });
});

test("a stalled read settles as a timeout after one retry", async () => {
  const original = globalThis.fetch;
  const calls = { n: 0 };
  globalThis.fetch = stalledFetch(calls) as typeof fetch;
  try {
    await withoutAbortSignalAny(async () => {
      const caller = new AbortController();
      const outcome = await fetchWithDeadline("https://example.test/x", { signal: caller.signal }, { timeoutMs: 20, retry: true });
      assert.equal(outcome.kind, "timeout");
      assert.equal(calls.n, 2);
    });
  } finally {
    globalThis.fetch = original;
  }
});

test("a stalled write settles as a timeout and is never retried", async () => {
  const original = globalThis.fetch;
  const calls = { n: 0 };
  globalThis.fetch = stalledFetch(calls) as typeof fetch;
  try {
    const outcome = await fetchWithDeadline("https://example.test/x", { method: "POST" }, { timeoutMs: 20, retry: false });
    assert.equal(outcome.kind, "timeout");
    assert.equal(calls.n, 1);
  } finally {
    globalThis.fetch = original;
  }
});
