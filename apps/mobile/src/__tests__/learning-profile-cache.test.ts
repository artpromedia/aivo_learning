import { test } from "node:test";
import assert from "node:assert/strict";
import {
  DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS,
  LearningProfileCache,
  type KeyValueStore,
  type LearningProfileProjection,
} from "../lib/learningProfileCache.ts";

/**
 * Durable last-synced cache for the native family learning-profile (D01):
 * one entry per learner, account-scoped, TTL-bounded, corrupt-tolerant,
 * cleared on 401/403 (remove) and sign-out (clear).
 */
function memStore(): { store: KeyValueStore; bag: Map<string, string> } {
  const bag = new Map<string, string>();
  const store: KeyValueStore = {
    async getItem(k) { return bag.has(k) ? (bag.get(k) as string) : null; },
    async setItem(k, v) { bag.set(k, v); },
    async removeItem(k) { bag.delete(k); },
  };
  return { store, bag };
}

const proj = (over: Partial<LearningProfileProjection> = {}): LearningProfileProjection => ({
  revisionId: "rev-1",
  profileVersion: 3,
  exactEnrolledGrade: "4",
  targetCurriculumGrade: "4",
  coverageCount: 2,
  effectiveAt: "2026-09-20T10:00:00Z",
  guardianReviewStatus: "pending",
  ...over,
});

test("a miss returns null; put/get round-trips with cachedAt and expiresAt", async () => {
  const { store } = memStore();
  const cache = new LearningProfileCache(store);
  assert.equal(await cache.get("l1"), null);
  await cache.put({ learnerId: "l1", projection: proj() }, () => 1234);
  const hit = await cache.get("l1", () => 2000);
  assert.equal(hit?.cachedAt, 1234);
  assert.equal(hit?.expiresAt, 1234 + DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS);
  assert.equal(hit?.projection.profileVersion, 3);
});

test("expired entries are refused and automatically purged from storage", async () => {
  const { store, bag } = memStore();
  const cache = new LearningProfileCache(store);
  const t0 = 1_700_000_000_000;
  await cache.put({ learnerId: "l1", projection: proj() }, () => t0);
  assert.ok(await cache.get("l1", () => t0 + DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS - 1));
  assert.equal(await cache.get("l1", () => t0 + DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS), null);
  assert.equal(bag.has("@aivo/learning-profile-cache"), false);
});

test("server-provided shorter expiry is honored and longer expiry is clamped to 24h max", async () => {
  const { store } = memStore();
  const cache = new LearningProfileCache(store);
  const t0 = 1_700_000_000_000;
  await cache.put({ learnerId: "l1", projection: proj(), expiresAt: t0 + 120_000 }, () => t0);
  const shortHit = await cache.get("l1", () => t0 + 1000);
  assert.equal(shortHit?.expiresAt, t0 + 120_000);
  assert.equal(await cache.get("l1", () => t0 + 120_000), null);

  await cache.put({ learnerId: "l2", projection: proj(), expiresAt: t0 + 48 * 60 * 60 * 1000 }, () => t0);
  const clamped = await cache.get("l2", () => t0 + 1000);
  assert.equal(clamped?.expiresAt, t0 + DEFAULT_LEARNING_PROFILE_CACHE_TTL_MS);
});

test("put replaces the prior snapshot for a learner (last-known-good, not a log)", async () => {
  const { store } = memStore();
  const cache = new LearningProfileCache(store);
  await cache.put({ learnerId: "l1", projection: proj({ profileVersion: 3 }) });
  await cache.put({ learnerId: "l1", projection: proj({ profileVersion: 4, revisionId: "rev-2" }) });
  const hit = await cache.get("l1");
  assert.equal(hit?.projection.profileVersion, 4);
  assert.equal(hit?.projection.revisionId, "rev-2");
});

test("entries are account-scoped — never shown to another account", async () => {
  const { store } = memStore();
  let acct: string | null = "a1";
  const cache = new LearningProfileCache(store, "@aivo/learning-profile-cache", { accountScope: () => acct });
  await cache.put({ learnerId: "l1", projection: proj() });
  acct = "a2";
  assert.equal(await cache.get("l1"), null); // a2 cannot see a1's snapshot
  acct = "a1";
  assert.ok(await cache.get("l1"));
});

test("remove drops one learner; clear drops everything", async () => {
  const { store } = memStore();
  const cache = new LearningProfileCache(store);
  await cache.put({ learnerId: "l1", projection: proj() });
  await cache.put({ learnerId: "l2", projection: proj() });
  await cache.remove("l1");
  assert.equal(await cache.get("l1"), null);
  assert.ok(await cache.get("l2"));
  await cache.clear();
  assert.equal(await cache.get("l2"), null);
});

test("a corrupt value degrades to a miss, never a crash", async () => {
  const { store, bag } = memStore();
  bag.set("@aivo/learning-profile-cache", "{not json");
  const cache = new LearningProfileCache(store);
  assert.equal(await cache.get("l1"), null);
});
