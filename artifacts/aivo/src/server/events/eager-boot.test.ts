/**
 * C10 fix round 2 — eager transport boot (events/eager-boot.ts).
 *
 * The transport binds inside getDb(); nothing called it at process start, so a fresh pod's
 * readiness probe judged a status nobody produced. This module attempts the boot without user
 * traffic (instrumentation hook + /api/ready) and retries a failed attempt on a timer. The
 * loader is injected here (tests never touch the real getDb()).
 */
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { startEagerTransportBoot, awaitEagerTransportBoot, _resetEagerBootForTests } from "./eager-boot";
import { _resetTransportStatusForTests, _setTransportStatusForTests } from "./transport";

const DEV = { NODE_ENV: "development", NATS_URL: "nats://broker:4222", NATS_JETSTREAM: "on" };

beforeEach(() => {
  _resetEagerBootForTests();
  _resetTransportStatusForTests();
  vi.spyOn(console, "error").mockImplementation(() => undefined);
  vi.spyOn(console, "log").mockImplementation(() => undefined);
});
afterEach(() => {
  vi.useRealTimers();
  _resetEagerBootForTests();
  _resetTransportStatusForTests();
  vi.restoreAllMocks();
});

describe("startEagerTransportBoot", () => {
  it("does nothing when no durable transport is declared (no NATS_URL)", () => {
    const loadDb = vi.fn(async () => ({}));
    const r = startEagerTransportBoot({ env: { NODE_ENV: "development" }, loadDb });
    expect(r).toEqual({ started: false, attempt: null, reason: "not_requested" });
    expect(loadDb).not.toHaveBeenCalled();
  });

  it("under NODE_ENV=test with no injected loader it never touches the real database (tests drive bootstrap themselves)", () => {
    const r = startEagerTransportBoot({ env: { NODE_ENV: "test", NATS_URL: "nats://broker:4222" } });
    expect(r).toEqual({ started: false, attempt: null, reason: "test_env" });
  });

  it("a status that was already attempted short-circuits (the bootstrap ran through another path)", () => {
    _setTransportStatusForTests({ required: "jetstream", active: null, state: "durable_degraded" });
    const loadDb = vi.fn(async () => ({}));
    expect(startEagerTransportBoot({ env: DEV, loadDb }).reason).toBe("already_booted");
    expect(loadDb).not.toHaveBeenCalled();
  });

  it("a failed attempt is retried on the timer until getDb() succeeds; afterwards it is a no-op", async () => {
    vi.useFakeTimers({ toFake: ["setTimeout", "clearTimeout"] });
    let calls = 0;
    const loadDb = vi.fn(async () => {
      calls += 1;
      if (calls === 1) throw new Error("ECONNREFUSED postgres");
      return {};
    });
    const first = startEagerTransportBoot({ env: DEV, loadDb, retryMs: 1_000 });
    expect(first.started).toBe(true);
    await expect(first.attempt).resolves.toBe(false); // attempt 1 failed
    expect(loadDb).toHaveBeenCalledTimes(1);
    expect(console.error).toHaveBeenCalledWith(expect.stringMatching(/eager transport boot attempt 1 failed; retrying in 1000ms/), expect.any(Error));

    await vi.advanceTimersByTimeAsync(1_000); // the retry fires
    expect(loadDb).toHaveBeenCalledTimes(2);
    await vi.advanceTimersByTimeAsync(0);
    const later = startEagerTransportBoot({ env: DEV, loadDb });
    expect(later).toEqual({ started: false, attempt: null, reason: "already_booted" });
    expect(loadDb).toHaveBeenCalledTimes(2);
  });

  it("concurrent callers join the in-flight attempt instead of starting another connect", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const loadDb = vi.fn(async () => {
      await gate;
      return {};
    });
    const a = startEagerTransportBoot({ env: DEV, loadDb });
    const b = startEagerTransportBoot({ env: DEV, loadDb });
    expect(a.started).toBe(true);
    expect(b).toMatchObject({ started: false, reason: "in_flight" });
    expect(b.attempt).toBe(a.attempt);
    expect(loadDb).toHaveBeenCalledTimes(1);
    release();
    await expect(a.attempt).resolves.toBe(true);
  });
});

describe("awaitEagerTransportBoot (what /api/ready calls)", () => {
  it("waits at most waitMs for the in-flight attempt, then reports; once booted it returns true without waiting", async () => {
    let release!: () => void;
    const gate = new Promise<void>((r) => (release = r));
    const loadDb = vi.fn(async () => {
      await gate;
      return {};
    });
    const started = Date.now();
    expect(await awaitEagerTransportBoot(30, { env: DEV, loadDb })).toBe(false); // still connecting
    expect(Date.now() - started).toBeLessThan(1_000);
    expect(loadDb).toHaveBeenCalledTimes(1);
    release();
    expect(await awaitEagerTransportBoot(1_000, { env: DEV, loadDb })).toBe(true); // joined the same attempt
    expect(await awaitEagerTransportBoot(0, { env: DEV, loadDb })).toBe(true); // done: no wait, no new attempt
    expect(loadDb).toHaveBeenCalledTimes(1);
  });

  it("a failed attempt settles the wait as false (the probe reports the status honestly, no hang)", async () => {
    const loadDb = vi.fn(async () => {
      throw new Error("migration failed");
    });
    expect(await awaitEagerTransportBoot(1_000, { env: DEV, loadDb, retryMs: 60_000 })).toBe(false);
  });
});
