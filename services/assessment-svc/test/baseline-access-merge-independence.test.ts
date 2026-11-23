/**
 * DISC-02 — compatible supports from different sources both survive, and an
 * unreadable source is never presented as "no supports".
 *
 * Reproduces the red-team finding against the exact merge function: an IEP
 * requiring reduced motion plus a parent-reported need for reduced audio
 * used to return reducedMotion true / reducedAudio false, because the first
 * tier declaring EITHER sensory flag claimed the whole pair.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ACCESS_SNAPSHOT_MAX_AGE_MS,
  EMPTY_ACCESS_CONTEXT,
  mergeAccessTiers,
  pickAccessSnapshot,
  resolveStartAccessContext,
  type BaselineAccessContext,
} from "../src/services/baseline-access-context.js";

test("official reduced motion + parent reduced audio: both supports are kept, each with its own source", () => {
  const merged = mergeAccessTiers([
    { source: "iep_official", signals: { sensory: { reducedMotion: true, reducedAudio: false } } },
    { source: "approved_revision", signals: {} },
    { source: "primary_parent", signals: { sensory: { reducedMotion: false, reducedAudio: true } } },
  ]);
  assert.deepEqual(merged.sensory, { reducedMotion: true, reducedAudio: true });
  assert.equal(merged.fieldSources.reducedMotion, "iep_official");
  assert.equal(merged.fieldSources.reducedAudio, "primary_parent");
  // Back-compat: `sensory` still names the first declarer.
  assert.equal(merged.fieldSources.sensory, "iep_official");
});

test("the reverse order also keeps both, and a lower tier never turns a flag off", () => {
  const merged = mergeAccessTiers([
    { source: "primary_parent", signals: { sensory: { reducedMotion: false, reducedAudio: true } } },
    { source: "teacher", signals: { sensory: { reducedMotion: true, reducedAudio: false } } },
    { source: "caregiver", signals: { sensory: { reducedMotion: false, reducedAudio: false } } },
  ]);
  assert.deepEqual(merged.sensory, { reducedMotion: true, reducedAudio: true });
  assert.equal(merged.fieldSources.reducedAudio, "primary_parent");
  assert.equal(merged.fieldSources.reducedMotion, "teacher");
});

test("a failed live load with no snapshot is unavailable, not empty", async () => {
  const failingDb = {
    select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => { throw new Error("db down"); } }) }) }) }),
  };
  const result = await resolveStartAccessContext(failingDb, { id: "l1", tenantId: "t1" }, {
    load: async () => {
      throw new Error("source unreadable");
    },
  });
  assert.equal(result.ok, false);
});

test("a failed live load falls back to the learner's own unexpired snapshot, labelled as such", async () => {
  const now = new Date("2026-11-21T12:00:00Z");
  const prior: BaselineAccessContext = {
    ...EMPTY_ACCESS_CONTEXT,
    requiresAAC: true,
    sensory: { reducedMotion: true, reducedAudio: true },
    fieldSources: { requiresAAC: "primary_parent", reducedMotion: "iep_official", reducedAudio: "primary_parent" },
    availability: { state: "current" },
  };
  const rows = [{ id: "s-prev", startedAt: new Date("2026-11-10T12:00:00Z"), state: { accessContext: prior } }];
  const db = { select: () => ({ from: () => ({ where: () => ({ orderBy: () => ({ limit: async () => rows }) }) }) }) };
  const result = await resolveStartAccessContext(db, { id: "l1", tenantId: "t1" }, {
    now,
    load: async () => {
      throw new Error("source unreadable");
    },
  });
  assert.equal(result.ok, true);
  if (!result.ok) return;
  assert.equal(result.context.requiresAAC, true);
  assert.deepEqual(result.context.sensory, { reducedMotion: true, reducedAudio: true });
  assert.equal(result.context.availability?.state, "last_authorized_snapshot");
});

test("snapshots expire, and a snapshot never seeds another snapshot", () => {
  const now = new Date("2026-11-21T12:00:00Z");
  const old = new Date(now.getTime() - ACCESS_SNAPSHOT_MAX_AGE_MS - 1000);
  const live: BaselineAccessContext = { ...EMPTY_ACCESS_CONTEXT, availability: { state: "current" } };
  assert.equal(pickAccessSnapshot([{ id: "a", startedAt: old, state: { accessContext: live } }], now), null);

  const fromSnapshot: BaselineAccessContext = {
    ...EMPTY_ACCESS_CONTEXT,
    availability: { state: "last_authorized_snapshot", snapshotSessionId: "x", snapshotAt: now.toISOString(), expiresAt: now.toISOString() },
  };
  assert.equal(pickAccessSnapshot([{ id: "b", startedAt: now, state: { accessContext: fromSnapshot } }], now), null);
});
