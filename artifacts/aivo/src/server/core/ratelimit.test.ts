import { describe, it, expect, beforeEach, afterEach, vi } from "vitest";
import {
  hitRateLimit,
  peekRateLimit,
  clearRateLimit,
  _resetRateLimits,
  _setRateLimitStore,
  checkRateLimit,
  checkRateLimitPolicy,
  peekSharedRateLimit,
  clearSharedRateLimit,
  rateLimitKey,
  RedisRateLimitStore,
  type RedisLikeClient,
} from "./ratelimit";

beforeEach(() => {
  _resetRateLimits();
  _setRateLimitStore(null); // drop any cached store resolution from a prior test
  vi.stubEnv("REDIS_URL", ""); // env-based resolution must not reach for a real Redis in tests
});

afterEach(() => {
  _setRateLimitStore(null);
  vi.unstubAllEnvs();
  vi.restoreAllMocks();
});

/**
 * Minimal in-test Redis fake with the exact command surface the limiter uses
 * (incr / pexpire / pttl / get / del / quit). Each command is atomic — a single
 * Map mutation per call — mirroring Redis's single-threaded execution, so two
 * "replica" store instances pointed at one fake share state the same way two
 * app replicas share one Redis.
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

  async get(key: string): Promise<string | null> {
    const e = this.live(key);
    return e ? String(e.value) : null;
  }

  async del(key: string): Promise<number> {
    return this.data.delete(key) ? 1 : 0;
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
  get: () => Promise.reject(new Error("ECONNREFUSED")),
  del: () => Promise.reject(new Error("ECONNREFUSED")),
};

describe("peekRateLimit", () => {
  it("does not consume budget", () => {
    const key = "k1";
    // Peeking 100 times must not trip a limit of 3.
    for (let i = 0; i < 100; i++) expect(peekRateLimit(key, 3).ok).toBe(true);
    // The window is still fresh: a real hit succeeds.
    expect(hitRateLimit(key, 3, 60_000).ok).toBe(true);
  });

  it("reflects the current window without incrementing it", () => {
    const key = "k2";
    hitRateLimit(key, 3, 60_000); // count = 1
    hitRateLimit(key, 3, 60_000); // count = 2
    expect(peekRateLimit(key, 3).ok).toBe(true);
    expect(peekRateLimit(key, 3).remaining).toBe(1);
  });
});

describe("clearRateLimit", () => {
  it("drops a single key's window", () => {
    const key = "k3";
    for (let i = 0; i < 5; i++) hitRateLimit(key, 3, 60_000);
    expect(peekRateLimit(key, 3).ok).toBe(false); // locked
    clearRateLimit(key);
    expect(peekRateLimit(key, 3).ok).toBe(true); // unlocked
  });
});

describe("learner PIN lockout flow (peek before verify, hit on fail, clear on success)", () => {
  const MAX = 5;
  const WINDOW = 15 * 60_000;
  const key = "learner-pin:learner-x";

  it("locks out after the failure budget is exhausted, then a correct PIN is rejected during lockout", () => {
    // Simulate repeated wrong-PIN attempts: each one peeks (gate) then, on
    // failure, consumes budget.
    let lockedAt = -1;
    for (let attempt = 1; attempt <= 8; attempt++) {
      if (!peekRateLimit(key, MAX).ok) {
        lockedAt = attempt; // gate blocks before verify — even a correct PIN
        break;
      }
      hitRateLimit(key, MAX, WINDOW); // this attempt's PIN was wrong
    }
    expect(lockedAt).toBeGreaterThan(0);
    expect(lockedAt).toBeLessThanOrEqual(MAX + 2);
    // While locked, the gate stays closed regardless of how many more tries.
    expect(peekRateLimit(key, MAX).ok).toBe(false);
  });

  it("a successful login clears accrued failures so the learner isn't locked next time", () => {
    hitRateLimit(key, MAX, WINDOW);
    hitRateLimit(key, MAX, WINDOW);
    hitRateLimit(key, MAX, WINDOW); // 3 prior failures this window
    // ...then the correct PIN is entered: gate is still open, verify succeeds,
    // and we clear the failure window.
    expect(peekRateLimit(key, MAX).ok).toBe(true);
    clearRateLimit(key);
    // A later wrong attempt starts from a clean budget.
    expect(peekRateLimit(key, MAX).ok).toBe(true);
    expect(peekRateLimit(key, MAX).remaining).toBe(MAX);
  });
});

describe("retryAfterSeconds", () => {
  it("is 0 while ok and ceil((resetAt - now)/1000) once denied", () => {
    const key = "ra-1";
    expect(hitRateLimit(key, 1, 30_000).retryAfterSeconds).toBe(0);
    const denied = hitRateLimit(key, 1, 30_000);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect(denied.retryAfterSeconds).toBeLessThanOrEqual(30);
    expect(denied.retryAfterSeconds).toBe(Math.max(1, Math.ceil((denied.resetAt - Date.now()) / 1000)));
  });
});

describe("rateLimitKey", () => {
  it("namespaces scope:id:bucket", () => {
    expect(rateLimitKey({ scope: "user", id: "u-1", bucket: "iep:read" })).toBe("user:u-1:iep:read");
    expect(rateLimitKey({ scope: "ip", id: "203.0.113.9", bucket: "mkt:contact" })).toBe(
      "ip:203.0.113.9:mkt:contact",
    );
  });

  it("an id containing the separator can't collide with another (id, bucket) pair", () => {
    const a = rateLimitKey({ scope: "user", id: "a:b", bucket: "c" });
    const b = rateLimitKey({ scope: "user", id: "a", bucket: "b:c" });
    expect(a).not.toBe(b);
  });
});

describe("checkRateLimitPolicy (most restrictive of user/tenant/ip)", () => {
  it("returns the denial with the longest retry when any policy denies", async () => {
    const policies = [
      { scope: "user" as const, id: "u1", bucket: "b", limit: 1, windowMs: 5_000 },
      { scope: "tenant" as const, id: "t1", bucket: "b", limit: 100, windowMs: 60_000 },
      { scope: "ip" as const, id: "203.0.113.9", bucket: "b", limit: 1, windowMs: 60_000 },
    ];
    expect((await checkRateLimitPolicy(policies)).ok).toBe(true);
    const denied = await checkRateLimitPolicy(policies);
    expect(denied.ok).toBe(false);
    // Both the user (5s window) and ip (60s window) policies are now over budget;
    // the most restrictive (longest wait) one wins.
    expect(denied.retryAfterSeconds).toBeGreaterThan(5);
    expect(denied.retryAfterSeconds).toBeLessThanOrEqual(60);
  });

  it("returns the tightest remaining budget when all policies allow", async () => {
    const policies = [
      { scope: "user" as const, id: "u2", bucket: "b", limit: 2, windowMs: 60_000 },
      { scope: "tenant" as const, id: "t2", bucket: "b", limit: 50, windowMs: 60_000 },
    ];
    const r = await checkRateLimitPolicy(policies);
    expect(r.ok).toBe(true);
    expect(r.remaining).toBe(1); // user policy (limit 2) is the tightest
  });
});

describe("distributed store — multi-replica + restart semantics", () => {
  it("two replicas share ONE window through the same Redis", async () => {
    const redis = new FakeRedis();
    const replicaA = new RedisRateLimitStore(redis);
    const replicaB = new RedisRateLimitStore(redis);
    const key = "user:u1:iep:read";

    // Replica A consumes the whole budget…
    for (let i = 0; i < 3; i++) expect((await replicaA.hit(key, 3, 60_000)).ok).toBe(true);
    // …and replica B — a different process in real life — sees it spent.
    const denied = await replicaB.hit(key, 3, 60_000);
    expect(denied.ok).toBe(false);
    expect(denied.remaining).toBe(0);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    // peek on B agrees without consuming budget.
    expect((await replicaB.peek(key, 3)).ok).toBe(false);
  });

  it("counts survive a process restart (new store instance, same Redis)", async () => {
    const redis = new FakeRedis();
    const before = new RedisRateLimitStore(redis);
    const key = "user:u2:export";
    await before.hit(key, 3, 60_000);
    await before.hit(key, 3, 60_000); // 2 of 3 consumed pre-restart

    const afterRestart = new RedisRateLimitStore(redis); // fresh instance = restarted replica
    const third = await afterRestart.hit(key, 3, 60_000);
    expect(third.ok).toBe(true);
    expect(third.remaining).toBe(0); // prior hits still count — unlike process memory
    expect((await afterRestart.hit(key, 3, 60_000)).ok).toBe(false);
  });

  it("clear drops the shared window for every replica", async () => {
    const redis = new FakeRedis();
    const replicaA = new RedisRateLimitStore(redis);
    const replicaB = new RedisRateLimitStore(redis);
    const key = "login:1.2.3.4:a@b.c";
    for (let i = 0; i < 5; i++) await replicaA.hit(key, 3, 60_000);
    expect((await replicaB.peek(key, 3)).ok).toBe(false);
    await replicaB.clear(key); // e.g. successful login on replica B
    expect((await replicaA.peek(key, 3)).remaining).toBe(3);
  });

  it("the async entrypoints ride an injected shared store", async () => {
    const redis = new FakeRedis();
    _setRateLimitStore(new RedisRateLimitStore(redis));
    const key = "user:u3:read";
    expect((await checkRateLimit(key, 2, 60_000)).ok).toBe(true);
    expect((await checkRateLimit(key, 2, 60_000)).ok).toBe(true);
    const denied = await checkRateLimit(key, 2, 60_000);
    expect(denied.ok).toBe(false);
    expect(denied.retryAfterSeconds).toBeGreaterThanOrEqual(1);
    expect((await peekSharedRateLimit(key, 2)).ok).toBe(false);
    await clearSharedRateLimit(key);
    expect((await peekSharedRateLimit(key, 2)).remaining).toBe(2);
  });
});

describe("production fail-closed", () => {
  it("throws a clear config error at first use when REDIS_URL is unset", async () => {
    vi.stubEnv("NODE_ENV", "production");
    vi.stubEnv("REDIS_URL", "");
    _setRateLimitStore(null); // force env-based store resolution
    await expect(checkRateLimit("k", 1, 1_000)).rejects.toThrow(/REDIS_URL is not configured/);
    // The rejection is sticky — later uses fail too (no silent recovery onto memory).
    await expect(peekSharedRateLimit("k", 1)).rejects.toThrow(/REDIS_URL/);
  });

  it("denies (ok:false, retryAfterSeconds > 0) and logs when Redis errors at check time", async () => {
    vi.stubEnv("NODE_ENV", "production");
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new RedisRateLimitStore(brokenRedis);
    const res = await store.hit("k", 100, 60_000);
    expect(res.ok).toBe(false);
    expect(res.remaining).toBe(0);
    expect(res.retryAfterSeconds).toBeGreaterThan(0);
    expect(errSpy).toHaveBeenCalledWith(
      expect.stringContaining("failing closed"),
      expect.any(Error),
    );
    // peek during an outage also refuses to open the gate.
    const peeked = await store.peek("k", 100);
    expect(peeked.ok).toBe(false);
    expect(peeked.remaining).toBe(0);
  });

  it("outside production a Redis error falls back to the in-process window", async () => {
    vi.stubEnv("NODE_ENV", "test");
    const errSpy = vi.spyOn(console, "error").mockImplementation(() => {});
    const store = new RedisRateLimitStore(brokenRedis);
    const res = await store.hit("fallback-key", 2, 60_000);
    expect(res.ok).toBe(true); // dev ergonomics: limiter still works per-node
    expect(errSpy).toHaveBeenCalled();
  });
});
