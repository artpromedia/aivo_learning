/**
 * P5 — distributed-ready cache + rate limiter.
 * Covers the in-process cache (TTL, LRU eviction, del), the cached() memoization + hit/miss stats,
 * the vitest bypass guard (no cross-test bleed), the pluggable rate-limit store, and a real
 * integration: getMasterBrain is cached per tenant and decideImprovement invalidates it.
 */
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  MemoryCache,
  cached,
  cacheDel,
  getCacheStats,
  _setCacheStore,
  _resetCache,
} from "../core/cache";
import {
  hitRateLimit,
  checkRateLimit,
  _resetRateLimits,
  _setRateLimitStore,
} from "../core/ratelimit";
import { getMasterBrain, decideImprovement } from "../services/brain/admin";

afterEach(() => {
  _setCacheStore(null); // restore vitest bypass → no bleed into other suites
  _resetRateLimits();
  _setRateLimitStore(null);
});

describe("MemoryCache", () => {
  it("stores, expires by TTL, and deletes", async () => {
    const c = new MemoryCache();
    await c.set("k", "v", 1000);
    expect(await c.get("k")).toBe("v");
    await c.set("gone", "x", 0); // already expired
    await new Promise((r) => setTimeout(r, 5));
    expect(await c.get("gone")).toBeNull();
    await c.del("k");
    expect(await c.get("k")).toBeNull();
  });

  it("evicts the least-recently-used entry past the cap", async () => {
    const prev = process.env.CACHE_MAX_ENTRIES;
    process.env.CACHE_MAX_ENTRIES = "2";
    try {
      const c = new MemoryCache();
      await c.set("a", "1", 10_000);
      await c.set("b", "2", 10_000);
      await c.get("a"); // touch a → b is now LRU
      await c.set("c", "3", 10_000); // evicts b
      expect(await c.get("a")).toBe("1");
      expect(await c.get("c")).toBe("3");
      expect(await c.get("b")).toBeNull();
    } finally {
      process.env.CACHE_MAX_ENTRIES = prev;
    }
  });
});

describe("cached()", () => {
  it("memoizes under an injected store and counts hits/misses", async () => {
    _resetCache(); // injects a fresh MemoryCache + zeroes stats
    let loads = 0;
    const load = () => {
      loads += 1;
      return Promise.resolve({ n: 42 });
    };
    const a = await cached("key", 10_000, load);
    const b = await cached("key", 10_000, load);
    expect(a).toEqual({ n: 42 });
    expect(b).toEqual({ n: 42 });
    expect(loads).toBe(1); // second served from cache
    expect(getCacheStats()).toMatchObject({ hits: 1, misses: 1 });

    await cacheDel("key");
    await cached("key", 10_000, load);
    expect(loads).toBe(2); // recomputed after invalidation
  });

  it("bypasses caching under vitest when no store is injected", async () => {
    _setCacheStore(null);
    let loads = 0;
    const load = () => {
      loads += 1;
      return Promise.resolve(1);
    };
    await cached("k", 10_000, load);
    await cached("k", 10_000, load);
    expect(loads).toBe(2); // no memoization → no cross-test bleed
  });
});

describe("rate limiter store", () => {
  it("checkRateLimit matches the in-process limiter by default", async () => {
    _setRateLimitStore(null);
    _resetRateLimits();
    const key = "actor:perm";
    expect((await checkRateLimit(key, 2, 60_000)).ok).toBe(true);
    expect((await checkRateLimit(key, 2, 60_000)).ok).toBe(true);
    expect((await checkRateLimit(key, 2, 60_000)).ok).toBe(false); // 3rd over limit 2
    expect(hitRateLimit("other", 1, 60_000).ok).toBe(true); // primitive still exported
  });

  it("delegates to an injected (e.g. Redis) store", async () => {
    const calls: string[] = [];
    _setRateLimitStore({
      async hit(key) {
        calls.push(key);
        return { ok: false, remaining: 0, resetAt: Date.now() + 1000, retryAfterSeconds: 1 };
      },
    });
    const r = await checkRateLimit("x", 999, 60_000);
    expect(r.ok).toBe(false);
    expect(calls).toEqual(["x"]);
  });
});

describe("brain master cache (integration)", () => {
  let db: Db;
  const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
  beforeEach(async () => {
    db = await createTestDb();
    await seed(db);
    _resetCache(); // enable caching (injected store) + zero stats
  });

  it("serves the second master-brain read from cache, busts it on decide", async () => {
    const first = await getMasterBrain(db, admin);
    const second = await getMasterBrain(db, admin);
    expect(second).toEqual(first);
    expect(getCacheStats()).toMatchObject({ hits: 1, misses: 1 }); // second was a cache hit

    // A human decision mutates brain_states → cache must be invalidated.
    const [imp] = await db
      .insert(s.brainImprovements)
      .values({ tenantId: T, learnerId: "liam", domain: "RF.3.3", text: "raise target", changeFrom: "10", changeTo: "15", signal: "above aim", audience: "parent", status: "open" })
      .returning();
    await decideImprovement(db, admin, imp.id, { decision: "approve" });

    await getMasterBrain(db, admin);
    expect(getCacheStats().misses).toBe(2); // recomputed after invalidation
  });
});
