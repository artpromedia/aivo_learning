/**
 * Lesson cache tests (I1). TTL, capacity (LRU eviction), per-learner listing,
 * and pruning — against an in-memory store with an injected clock.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { createMemoryStore, type KeyValueStore } from "../storage";
import { LessonCache } from "../lessonCache";

const DAY = 24 * 60 * 60 * 1000;

describe("LessonCache", () => {
  let store: KeyValueStore;

  beforeEach(() => {
    store = createMemoryStore();
  });

  it("stores and retrieves a fresh lesson", async () => {
    const cache = new LessonCache(store);
    await cache.put({ id: "l1", learnerId: "L1", payload: { title: "Fractions" } }, () => 1000);
    const hit = await cache.get<{ title: string }>("l1", () => 1000);
    expect(hit?.payload.title).toBe("Fractions");
  });

  it("returns null for a missing lesson", async () => {
    const cache = new LessonCache(store);
    expect(await cache.get("nope")).toBeNull();
  });

  it("treats an expired lesson as a miss (TTL)", async () => {
    const cache = new LessonCache(store, "@aivo/lesson_cache", { ttlMs: DAY });
    await cache.put({ id: "l1", learnerId: "L1", payload: 1 }, () => 0);
    expect(await cache.get("l1", () => DAY + 1)).toBeNull(); // just past TTL
    expect(await cache.get("l1", () => DAY - 1)).not.toBeNull(); // still fresh
  });

  it("evicts the oldest beyond maxEntries (LRU by cachedAt)", async () => {
    const cache = new LessonCache(store, "@aivo/lesson_cache", { maxEntries: 2 });
    await cache.put({ id: "a", learnerId: "L1", payload: 1 }, () => 1);
    await cache.put({ id: "b", learnerId: "L1", payload: 1 }, () => 2);
    await cache.put({ id: "c", learnerId: "L1", payload: 1 }, () => 3); // evicts "a"
    const ids = (await cache.list("L1", () => 3)).map((e) => e.id);
    expect(ids).toEqual(["c", "b"]); // newest first, "a" gone
    expect(await cache.get("a", () => 3)).toBeNull();
  });

  it("replacing an id updates in place without growing the cache", async () => {
    const cache = new LessonCache(store);
    await cache.put({ id: "l1", learnerId: "L1", payload: { v: 1 } }, () => 1);
    await cache.put({ id: "l1", learnerId: "L1", payload: { v: 2 } }, () => 2);
    const list = await cache.list(undefined, () => 2);
    expect(list).toHaveLength(1);
    expect((list[0].payload as { v: number }).v).toBe(2);
  });

  it("lists only a given learner's fresh lessons, newest first", async () => {
    const cache = new LessonCache(store);
    await cache.put({ id: "a", learnerId: "L1", payload: 1 }, () => 1);
    await cache.put({ id: "b", learnerId: "L2", payload: 1 }, () => 2);
    await cache.put({ id: "c", learnerId: "L1", payload: 1 }, () => 3);
    const ids = (await cache.list("L1", () => 3)).map((e) => e.id);
    expect(ids).toEqual(["c", "a"]);
  });

  it("prune() drops expired entries and reports the count", async () => {
    const cache = new LessonCache(store, "@aivo/lesson_cache", { ttlMs: DAY });
    await cache.put({ id: "old", learnerId: "L1", payload: 1 }, () => 0);
    await cache.put({ id: "new", learnerId: "L1", payload: 1 }, () => DAY);
    const removed = await cache.prune(() => DAY + 1); // "old" is now expired
    expect(removed).toBe(1);
    expect((await cache.list("L1", () => DAY + 1)).map((e) => e.id)).toEqual(["new"]);
  });

  it("clear() empties the cache", async () => {
    const cache = new LessonCache(store);
    await cache.put({ id: "l1", learnerId: "L1", payload: 1 });
    await cache.clear();
    expect(await cache.list()).toEqual([]);
  });
});
