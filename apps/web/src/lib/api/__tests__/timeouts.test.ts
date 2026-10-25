import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { viaService, viaServiceWrite } from "../wire/transport";
import { READ_TIMEOUT_MS, WRITE_TIMEOUT_MS, deadlineSignal } from "../wire/timeout";

/** A fetch that never answers, but rejects like the platform does when its signal aborts. */
function stalledFetch() {
  return vi.fn((_url: string, init?: RequestInit) =>
    new Promise<Response>((_resolve, reject) => {
      init?.signal?.addEventListener("abort", () => reject(new DOMException("aborted", "AbortError")), { once: true });
    }),
  );
}

const fallback = () => Promise.resolve({ status: "error" as const, error: { code: "FIXTURE", message: "fixture" } });

beforeEach(() => {
  vi.useFakeTimers();
});

afterEach(() => {
  vi.useRealTimers();
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("F02 request deadlines", () => {
  it("a stalled read yields REQUEST_TIMEOUT after the default deadline and is retried exactly once", async () => {
    const fetchMock = stalledFetch();
    vi.stubGlobal("fetch", fetchMock);
    const pending = viaService("family", "/learners", (w: unknown) => w, fallback);
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS - 1);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1 + 500 + READ_TIMEOUT_MS);
    const res = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res.status).toBe("error");
    expect(res.error?.code).toBe("REQUEST_TIMEOUT");
    expect(res.error?.details).toEqual({ retryable: true });
  });

  it("honours a per-call timeoutMs", async () => {
    const fetchMock = stalledFetch();
    vi.stubGlobal("fetch", fetchMock);
    const pending = viaService("family", "/learners", (w: unknown) => w, fallback, { timeoutMs: 1_000 });
    await vi.advanceTimersByTimeAsync(1_000 + 500 + 1_000);
    expect((await pending).error?.code).toBe("REQUEST_TIMEOUT");
  });

  it("a stalled write times out after 30 s and is never retried", async () => {
    const fetchMock = stalledFetch();
    vi.stubGlobal("fetch", fetchMock);
    const pending = viaServiceWrite("family", "/learners", { method: "POST", body: { a: 1 } }, (w: unknown) => w, fallback);
    await vi.advanceTimersByTimeAsync(WRITE_TIMEOUT_MS + 5_000);
    const res = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.error?.code).toBe("REQUEST_TIMEOUT");
  });

  it("retries a read once on a 503 and returns the second answer", async () => {
    const fetchMock = vi
      .fn()
      .mockResolvedValueOnce(new Response(JSON.stringify({ error: "busy" }), { status: 503 }))
      .mockResolvedValueOnce(new Response(JSON.stringify({ ok: true }), { status: 200 }));
    vi.stubGlobal("fetch", fetchMock);
    const pending = viaService("family", "/learners", (w: { ok: boolean }) => w.ok, fallback);
    await vi.advanceTimersByTimeAsync(600);
    const res = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(2);
    expect(res).toEqual({ status: "success", data: true });
  });

  it("does not retry a write that fails on the network", async () => {
    const fetchMock = vi.fn().mockRejectedValue(new TypeError("Failed to fetch"));
    vi.stubGlobal("fetch", fetchMock);
    const res = await viaServiceWrite("family", "/learners", { method: "PATCH", body: {} }, (w: unknown) => w, fallback);
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.error?.code).toBe("SERVICE_UNREACHABLE");
    expect(res.error?.details).toEqual({ retryable: true });
  });

  it("a caller abort still aborts, is not reported as a timeout, and is not retried", async () => {
    const fetchMock = stalledFetch();
    vi.stubGlobal("fetch", fetchMock);
    const caller = new AbortController();
    const pending = viaService("family", "/learners", (w: unknown) => w, fallback, { signal: caller.signal });
    caller.abort();
    await vi.advanceTimersByTimeAsync(READ_TIMEOUT_MS * 3);
    const res = await pending;
    expect(fetchMock).toHaveBeenCalledTimes(1);
    expect(res.error?.code).not.toBe("REQUEST_TIMEOUT");
  });

  it("falls back to a manual AbortController when AbortSignal.any is missing (React Native)", () => {
    const original = (AbortSignal as { any?: unknown }).any;
    (AbortSignal as { any?: unknown }).any = undefined;
    try {
      const caller = new AbortController();
      const d = deadlineSignal(10_000, caller.signal);
      expect(d.signal.aborted).toBe(false);
      caller.abort();
      expect(d.signal.aborted).toBe(true);
      expect(d.timedOut()).toBe(false);
      d.clear();
    } finally {
      (AbortSignal as { any?: unknown }).any = original;
    }
  });
});
