import { test, describe } from "node:test";
import assert from "node:assert/strict";
import { IepCanonicalCache, type KeyValueStore } from "../lib/iepCanonicalCache.ts";

function memStore(): KeyValueStore {
  const map = new Map<string, string>();
  return {
    async getItem(key) { return map.has(key) ? map.get(key)! : null; },
    async setItem(key, value) { map.set(key, value); },
    async removeItem(key) { map.delete(key); },
  };
}

describe("IepCanonicalCache — last-known-good offline read cache", () => {
  test("a miss returns null (never a fabricated/empty summary)", async () => {
    const cache = new IepCanonicalCache(memStore());
    assert.equal(await cache.get("l-1", "learner_overview"), null);
  });

  test("put then get round-trips the payload with a real cachedAt timestamp", async () => {
    const cache = new IepCanonicalCache(memStore());
    const now = () => 1_700_000_000_000;
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { hello: "world" } }, now);
    const entry = await cache.get<{ hello: string }>("l-1", "learner_overview");
    assert.ok(entry);
    assert.equal(entry!.payload.hello, "world");
    assert.equal(entry!.cachedAt, 1_700_000_000_000);
  });

  test("a fresh successful read REPLACES the prior snapshot for the same (learnerId, kind) — last-known-good, not a history log", async () => {
    const cache = new IepCanonicalCache(memStore());
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { v: 1 } }, () => 1000);
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { v: 2 } }, () => 2000);
    const entry = await cache.get<{ v: number }>("l-1", "learner_overview");
    assert.equal(entry!.payload.v, 2);
    assert.equal(entry!.cachedAt, 2000);
  });

  test("learner_overview and family_overview are independent slots for the same learner", async () => {
    const cache = new IepCanonicalCache(memStore());
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { who: "staff" } }, () => 1);
    await cache.put({ learnerId: "l-1", kind: "family_overview", payload: { who: "family" } }, () => 2);
    assert.equal((await cache.get<{ who: string }>("l-1", "learner_overview"))!.payload.who, "staff");
    assert.equal((await cache.get<{ who: string }>("l-1", "family_overview"))!.payload.who, "family");
  });

  test("different learners never see each other's cached summary", async () => {
    const cache = new IepCanonicalCache(memStore());
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { name: "Ana" } }, () => 1);
    await cache.put({ learnerId: "l-2", kind: "learner_overview", payload: { name: "Ben" } }, () => 1);
    assert.equal((await cache.get<{ name: string }>("l-1", "learner_overview"))!.payload.name, "Ana");
    assert.equal((await cache.get<{ name: string }>("l-2", "learner_overview"))!.payload.name, "Ben");
  });

  test("a corrupt cache entry degrades to a miss, never throws", async () => {
    const store = memStore();
    await store.setItem("@aivo/iep-canonical-cache", "{not json");
    const cache = new IepCanonicalCache(store);
    assert.equal(await cache.get("l-1", "learner_overview"), null);
  });

  test("clear() drops every cached summary (sign-out hygiene)", async () => {
    const cache = new IepCanonicalCache(memStore());
    await cache.put({ learnerId: "l-1", kind: "learner_overview", payload: { a: 1 } }, () => 1);
    await cache.clear();
    assert.equal(await cache.get("l-1", "learner_overview"), null);
  });

  test("a snapshot read under another actor/tenant/role scope is a miss, and a new scope drops older scopes", async () => {
    const cache = new IepCanonicalCache(memStore());
    const a = JSON.stringify(["u-1", "t-1", "parent", "l-1", "family"]);
    const b = JSON.stringify(["u-2", "t-1", "parent", "l-1", "family"]);
    await cache.put({ learnerId: "l-1", kind: "family_overview", scope: a, payload: { v: 1 } }, () => 1);
    assert.equal((await cache.get<{ v: number }>("l-1", "family_overview", a))!.payload.v, 1);
    assert.equal(await cache.get("l-1", "family_overview", b), null);
    assert.equal(await cache.get("l-1", "family_overview"), null);
    await cache.put({ learnerId: "l-1", kind: "family_overview", scope: b, payload: { v: 2 } }, () => 2);
    assert.equal(await cache.get("l-1", "family_overview", a), null);
  });
});
