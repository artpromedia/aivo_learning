import { test, describe } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_IEP_CACHE_TTL_MS,
  IepCanonicalCache,
  type KeyValueStore,
} from "../lib/iepCanonicalCache.ts";

function memStore(): { store: KeyValueStore; map: Map<string, string> } {
  const map = new Map<string, string>();
  const store: KeyValueStore = {
    async getItem(key) { return map.has(key) ? map.get(key)! : null; },
    async setItem(key, value) { map.set(key, value); },
    async removeItem(key) { map.delete(key); },
  };
  return { store, map };
}

describe("IepCanonicalCache — last-known-good offline read cache", () => {
  test("a miss returns null (never a fabricated/empty summary)", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    assert.equal(await cache.get("l-1", "learner_overview"), null);
  });

  test("put then get round-trips the payload with real cachedAt and expiresAt timestamps", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    const now = () => 1_700_000_000_000;
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { hello: "world" } }, now);
    const entry = await cache.get<{ hello: string }>("l-1", "learner_overview", undefined, () => 1_700_000_001_000);
    assert.ok(entry);
    assert.equal(entry!.payload.hello, "world");
    assert.equal(entry!.cachedAt, 1_700_000_000_000);
    assert.equal(entry!.expiresAt, 1_700_000_000_000 + DEFAULT_IEP_CACHE_TTL_MS);
  });

  test("expired entries are refused and automatically purged from storage", async () => {
    const { store, map } = memStore();
    const cache = new IepCanonicalCache(store);
    const t0 = 1_700_000_000_000;
    await cache.put({ learnerId: "l-1", kind: "family_overview", payload: { ok: true } }, () => t0);
    assert.ok(await cache.get("l-1", "family_overview", undefined, () => t0 + DEFAULT_IEP_CACHE_TTL_MS - 1));
    assert.equal(await cache.get("l-1", "family_overview", undefined, () => t0 + DEFAULT_IEP_CACHE_TTL_MS), null);
    assert.equal(map.has("@aivo/iep-canonical-cache"), false);
  });

  test("respects shorter server-provided expiry and clamps longer expiry to 24h max", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    const t0 = 1_700_000_000_000;
    await cache.put(
      { learnerId: "l-1", kind: "family_overview", payload: { a: 1 }, expiresAt: t0 + 60_000 },
      () => t0,
    );
    const shortHit = await cache.get("l-1", "family_overview", undefined, () => t0 + 30_000);
    assert.equal(shortHit?.expiresAt, t0 + 60_000);
    assert.equal(await cache.get("l-1", "family_overview", undefined, () => t0 + 60_001), null);

    await cache.put(
      { learnerId: "l-2", kind: "family_overview", payload: { a: 2 }, expiresAt: t0 + 7 * 24 * 60 * 60 * 1000 },
      () => t0,
    );
    const clampedHit = await cache.get("l-2", "family_overview", undefined, () => t0 + 1000);
    assert.equal(clampedHit?.expiresAt, t0 + DEFAULT_IEP_CACHE_TTL_MS);
  });

  test("a fresh successful read REPLACES the prior snapshot for the same (learnerId, kind) — last-known-good, not a history log", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { v: 1 } }, () => 1000);
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { v: 2 } }, () => 2000);
    const entry = await cache.get<{ v: number }>("l-1", "learner_overview", undefined, () => 2500);
    assert.equal(entry!.payload.v, 2);
    assert.equal(entry!.cachedAt, 2000);
  });

  test("learner_overview and family_overview are independent slots for the same learner", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { who: "staff" } }, () => 100);
    await cache.put({ learnerId: "l-1", kind: "family_overview", payload: { who: "family" } }, () => 200);
    assert.equal((await cache.get<{ who: string }>("l-1", "learner_overview", undefined, () => 300))!.payload.who, "staff");
    assert.equal((await cache.get<{ who: string }>("l-1", "family_overview", undefined, () => 300))!.payload.who, "family");
  });

  test("different learners never see each other's cached summary and removeLearner drops only that learner", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { name: "Ana" } }, () => 100);
    await cache.put({ learnerId: "l-2", kind: "learner_overview", payload: { name: "Ben" } }, () => 100);
    assert.equal((await cache.get<{ name: string }>("l-1", "learner_overview", undefined, () => 200))!.payload.name, "Ana");
    assert.equal((await cache.get<{ name: string }>("l-2", "learner_overview", undefined, () => 200))!.payload.name, "Ben");
    await cache.removeLearner("l-1");
    assert.equal(await cache.get("l-1", "learner_overview", undefined, () => 200), null);
    assert.equal((await cache.get<{ name: string }>("l-2", "learner_overview", undefined, () => 200))!.payload.name, "Ben");
  });

  test("a corrupt cache entry degrades to a miss, never throws", async () => {
    const { store } = memStore();
    await store.setItem("@aivo/iep-canonical-cache", "{not json");
    const cache = new IepCanonicalCache(store);
    assert.equal(await cache.get("l-1", "learner_overview"), null);
  });

  test("clear() drops every cached summary (sign-out hygiene)", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { a: 1 } }, () => 100);
    await cache.clear();
    assert.equal(await cache.get("l-1", "learner_overview", undefined, () => 200), null);
  });

  test("a snapshot read under another actor/tenant/role scope is a miss, and a new scope drops older scopes", async () => {
    const cache = new IepCanonicalCache(memStore().store);
    const a = JSON.stringify(["u-1", "t-1", "parent", "l-1", "family"]);
    const b = JSON.stringify(["u-2", "t-1", "parent", "l-1", "family"]);
    await cache.put({ learnerId: "l-1", kind: "family_overview", scope: a, payload: { v: 1 } }, () => 100);
    assert.equal((await cache.get<{ v: number }>("l-1", "family_overview", a, () => 200))!.payload.v, 1);
    assert.equal(await cache.get("l-1", "family_overview", b, () => 200), null);
    assert.equal(await cache.get("l-1", "family_overview", undefined, () => 200), null);
    await cache.put({ learnerId: "l-1", kind: "family_overview", scope: b, payload: { v: 2 } }, () => 200);
    assert.equal(await cache.get("l-1", "family_overview", a, () => 300), null);
  });
});
