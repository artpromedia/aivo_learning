/**
 * Distributed, fail-closed rate limiter:
 *  - non-production keeps the zero-infra in-memory window;
 *  - with Redis, every replica shares ONE window and budgets survive restarts;
 *  - production REQUIRES Redis: missing REDIS_URL throws at first use, and a Redis
 *    outage denies requests (never silently degrades to a per-node window);
 *  - consuming routes translate retryAfterSeconds into a Retry-After header on 429.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import type { NextRequest } from "next/server";
import {
  rateLimit,
  clientIp,
  __resetRateLimits,
  __setRateLimitStore,
  RedisRateLimitStore,
  type RedisLikeClient,
} from "../rate-limit";

beforeEach(() => {
  __resetRateLimits();
  __setRateLimitStore(null); // drop any cached store resolution from a prior test
  vi.stubEnv("REDIS_URL", ""); // env-based resolution must not reach for a real Redis in tests
});

afterEach(() => {
  __setRateLimitStore(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/**
 * Minimal in-test Redis fake covering the exact command surface the limiter uses
 * (incr / pexpire / pttl / quit). Each command is one atomic Map mutation,
 * mirroring Redis's single-threaded execution, so two "replica" store instances
 * pointed at one fake share state like two app replicas share one Redis.
 */
class FakeRedis implements RedisLikeClient {
  private data = new Map<string, { value: number; expiresAt: number | null }>();

  private live(key: string): { value: number; expiresAt: number | null } | null {
    const e = this.data.get(key);
    if (!e) return null;
    if (e.expiresAt !== null && Date.now() >= e.expiresAt) {
      this.data.delete(key);
      return null;
    }
    return e;
  }

  async incr(key: string): Promise<number> {
    const e = this.live(key);
    if (!e) {
      this.data.set(key, { value: 1, expiresAt: null });
      return 1;
    }
    e.value += 1;
    return e.value;
  }

  async pexpire(key: string, ms: number): Promise<number> {
    const e = this.live(key);
    if (!e) return 0;
    e.expiresAt = Date.now() + ms;
    return 1;
  }

  async pttl(key: string): Promise<number> {
    const e = this.live(key);
    if (!e) return -2;
    if (e.expiresAt === null) return -1;
    return Math.max(0, e.expiresAt - Date.now());
  }

  async quit(): Promise<string> {
    return "OK";
  }
}

/** A client whose every command fails — simulates a Redis outage. */
const brokenRedis: RedisLikeClient = {
  incr: () => Promise.reject(new Error("ECONNREFUSED")),
  pexpire: () => Promise.reject(new Error("ECONNREFUSED")),
  pttl: () => Promise.reject(new Error("ECONNREFUSED")),
};

describe("in-memory window (non-production default)", () => {
  it("allows up to the limit, then denies with a retryAfterSeconds until reset", async () => {
    const t0 = 1_000_000;
    for (let i = 0; i < 3; i++) {
      const r = await rateLimit("k", 3, 60_000, t0 + i);
      expect(r.ok).toBe(true);
      expect(r.retryAfterSeconds).toBe(0);
    }
    const denied = await rateLimit("k", 3, 60_000, t0 + 10);
    expect(denied.ok).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBe(Math.ceil((denied.resetAt - (t0 + 10)) / 1000));
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    // A fresh window opens once the old one expires.
    expect((await rateLimit("k", 3, 60_000, t0 + 60_001)).ok).toBe(true);
  });
});

describe("Redis store — multi-replica + restart semantics", () => {
  it("two replicas share ONE window through the same Redis", async () => {
    const redis = new FakeRedis();
    const replicaA = new RedisRateLimitStore(redis);
    const replicaB = new RedisRateLimitStore(redis);
    const key = "support:198.51.100.1";

    for (let i = 0; i < 3; i++) expect((await replicaA.hit(key, 3, 60_000, Date.now())).ok).toBe(true);
    // Replica A spent the budget — replica B must see the same window.
    const denied = await replicaB.hit(key, 3, 60_000, Date.now());
    expect(denied.ok).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });

  it("counts survive a process restart (new store instance, same Redis)", async () => {
    const redis = new FakeRedis();
    const before = new RedisRateLimitStore(redis);
    const key = "feedback:198.51.100.2";
    await before.hit(key, 3, 60_000, Date.now());
    await before.hit(key, 3, 60_000, Date.now()); // 2 of 3 consumed pre-restart

    const afterRestart = new RedisRateLimitStore(redis); // fresh instance = restarted replica
    const third = await afterRestart.hit(key, 3, 60_000, Date.now());
    expect(third.ok).toBe(true);
    expect(third.remaining).toBe(0); // prior hits still count — unlike process memory
    expect((await afterRestart.hit(key, 3, 60_000, Date.now())).ok).toBe(false);
  });

  it("rateLimit() rides an injected shared store", async () => {
    const redis = new FakeRedis();
    __setRateLimitStore(new RedisRateLimitStore(redis));
    expect((await rateLimit("x", 1, 60_000)).ok).toBe(true);
    const denied = await rateLimit("x", 1, 60_000);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
  });
});

describe("production fail-closed", () => {
  it("throws a clear config error at first use when REDIS_URL is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REDIS_URL", "");
    __setRateLimitStore(null);
    await expect(rateLimit("k", 5, 60_000)).rejects.toThrow(/REDIS_URL is not configured/);
    // The rejection is sticky — later uses keep failing (no silent memory fallback).
    await expect(rateLimit("k", 5, 60_000)).rejects.toThrow(/REDIS_URL/);
  });

  it("denies (ok:false, retryAfterSeconds > 0) and logs when Redis errors at check time", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new RedisRateLimitStore(brokenRedis);
    const res = await store.hit("k", 100, 60_000, Date.now());
    expect(res.ok).toBe(false);
    expect(res.remaining).toBe(0);
    expect(res.retryAfterSeconds).toBeGreaterThan(0);
    expect(errSpy).toHaveBeenCalledWith(expect.stringContaining("failing closed"), expect.any(Error));
  });

  it("outside production a Redis error falls back to the in-memory window", async () => {
    vi.stubEnv("NODE_ENV", "test");
    vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new RedisRateLimitStore(brokenRedis);
    expect((await store.hit("fk", 2, 60_000, Date.now())).ok).toBe(true);
  });
});

describe("clientIp", () => {
  it("prefers the first x-forwarded-for hop", () => {
    expect(clientIp(new Headers({ "x-forwarded-for": "203.0.113.5, 10.0.0.1" }))).toBe("203.0.113.5");
    expect(clientIp(new Headers({ "x-real-ip": "198.51.100.9" }))).toBe("198.51.100.9");
    expect(clientIp(new Headers())).toBe("0.0.0.0");
  });
});

describe("consuming route sends Retry-After on 429 (support request intake)", () => {
  it("responds 429 with a Retry-After header once the per-IP budget is spent", async () => {
    const { POST } = await import("@/app/api/support/requests/route");
    const ip = "203.0.113.42";
    const post = () =>
      POST(
        new Request("http://localhost/api/support/requests", {
          method: "POST",
          headers: { "x-forwarded-for": ip },
          body: new FormData(), // invalid form → 422, but that's past the limiter
        }) as unknown as NextRequest,
      );
    // Budget is 5 per 10 minutes per IP; the first five must not be 429.
    for (let i = 0; i < 5; i++) {
      const res = await post();
      expect(res.status).not.toBe(429);
    }
    const res = await post();
    expect(res.status).toBe(429);
    const retryAfter = Number(res.headers.get("retry-after"));
    expect(Number.isFinite(retryAfter)).toBe(true);
    expect(retryAfter).toBeGreaterThanOrEqual(1);
    expect(retryAfter).toBeLessThanOrEqual(600); // window is 10 minutes
  });
});
