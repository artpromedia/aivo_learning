/**
 * Native add-learner: a save whose answer was lost must be retried with the
 * same operation key after the app is closed and reopened.
 *
 * identity-svc commits the learner, the answer is lost (503), the parent
 * reopens the app and saves again. The key used to live only in a React ref,
 * so the second save carried a new key and created the same child twice.
 *
 * The pending save is now part of the app's persisted onboarding state: one
 * record per signed-in guardian in the secure store, read back when the flow
 * opens, removed when the save is confirmed, refused for certain or
 * abandoned, and reused only for the same child
 * (apps/web/src/lib/api/pending-learner-create.ts, shared with web).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import {
  clearPendingLearnerCreate,
  loadPendingLearnerCreate,
  pendingLearnerCreateKeyFor,
  progressKeyFor,
  progressPointerKeyFor,
  savePendingLearnerCreate,
  type ProgressStore,
} from "../components/onboarding/onboardingProgress.ts";
import {
  PENDING_LEARNER_CREATE_MAX_AGE_MS,
  isSameUnsavedChild,
  parsePendingLearnerCreate,
  serializePendingLearnerCreate,
} from "../../../web/src/lib/api/pending-learner-create.ts";

const root = join(import.meta.dirname, "..", "..", "..", "..");
const screen = readFileSync(join(root, "apps/mobile/src/screens/Onboarding.tsx"), "utf8");

function memoryStore(): ProgressStore & { data: Map<string, string> } {
  const data = new Map<string, string>();
  return {
    data,
    async getItem(key) {
      return data.get(key) ?? null;
    },
    async setItem(key, value) {
      data.set(key, value);
    },
    async removeItem(key) {
      data.delete(key);
    },
  };
}

const body = { firstName: "Mila", dateOfBirth: "2020-01-15", grade: "1", zipCode: "90210", country: "US" };
const pending = { key: "learner-create.3f0c7d52-9f1e-4c55-9d0a-1f6f3d1f2a10", body };
const NOW = Date.parse("2026-11-15T12:00:00Z");

test("the record is keyed by the signed-in guardian, with a key the secure store accepts", () => {
  const key = pendingLearnerCreateKeyFor("user/1:a");
  assert.equal(key, "aivo.onboarding.user_1_a.pending-learner-create");
  assert.match(key, /^[\w.-]+$/);
  assert.notEqual(key, pendingLearnerCreateKeyFor("user-2"));
  // It cannot collide with a learner's progress record or the resume pointer.
  assert.notEqual(key, progressPointerKeyFor("user/1:a"));
  assert.notEqual(key, progressKeyFor("user/1:a", "pending-learner-create-x"));
});

test("a pending save survives closing the app and is read back for the same guardian only", async () => {
  const store = memoryStore();
  await savePendingLearnerCreate(store, "guardian-1", serializePendingLearnerCreate(pending, NOW));

  // The app is closed and reopened: only the store is left.
  const raw = await loadPendingLearnerCreate(store, "guardian-1");
  assert.deepEqual(parsePendingLearnerCreate(raw, NOW + 60_000), { key: pending.key, body, restored: true });
  assert.equal(await loadPendingLearnerCreate(store, "guardian-2"), null, "another guardian on this device sees nothing");
  assert.equal(await loadPendingLearnerCreate(store, ""), null);
});

test("saving nothing, or clearing, removes the record", async () => {
  const store = memoryStore();
  await savePendingLearnerCreate(store, "guardian-1", serializePendingLearnerCreate(pending, NOW));
  await savePendingLearnerCreate(store, "guardian-1", null);
  assert.equal(store.data.size, 0);

  await savePendingLearnerCreate(store, "guardian-1", serializePendingLearnerCreate(pending, NOW));
  await clearPendingLearnerCreate(store, "guardian-1");
  assert.equal(store.data.size, 0);
});

test("a store that fails never breaks the flow", async () => {
  const broken: ProgressStore = {
    async getItem() {
      throw new Error("keychain locked");
    },
    async setItem() {
      throw new Error("value too large");
    },
    async removeItem() {
      throw new Error("keychain locked");
    },
  };
  assert.equal(await loadPendingLearnerCreate(broken, "guardian-1"), null);
  await savePendingLearnerCreate(broken, "guardian-1", "x");
  await savePendingLearnerCreate(broken, "guardian-1", null);
  await clearPendingLearnerCreate(broken, "guardian-1");
});

test("a restored record is reused for the same child only, and not after a day", () => {
  const raw = serializePendingLearnerCreate(pending, NOW);
  const restored = parsePendingLearnerCreate(raw, NOW + 1_000);
  assert.ok(restored?.restored);
  assert.equal(isSameUnsavedChild(restored.body, { ...body, grade: "2" }), true);
  assert.equal(isSameUnsavedChild(restored.body, { ...body, firstName: "Milo" }), false, "a twin is another child");
  assert.equal(isSameUnsavedChild(restored.body, { ...body, dateOfBirth: "2019-01-15" }), false);
  assert.equal(parsePendingLearnerCreate(raw, NOW + PENDING_LEARNER_CREATE_MAX_AGE_MS + 1), null);
});

test("the screen restores the pending save when it opens and waits for it before a save", () => {
  assert.match(screen, /loadPendingLearnerCreate\(secureKeyValueStore, userId\)/);
  assert.match(screen, /pendingLearnerCreateRef\.current = parsePendingLearnerCreate\(raw\)/);
  // The save reads the ref, so it must not run ahead of the restore.
  const create = screen.slice(screen.indexOf("const createLearner = async () => {"));
  const waits = create.indexOf("await pendingLearnerCreateRestored.current;");
  const submits = create.indexOf("submitLearnerCreate(pendingLearnerCreateRef.current,");
  assert.ok(waits > 0 && submits > waits, "the restore is awaited before submitLearnerCreate reads the ref");
});

test("the screen persists every outcome of a save and clears the record on Maybe later", () => {
  const create = screen.slice(screen.indexOf("const createLearner = async () => {"));
  const sets = create.indexOf("pendingLearnerCreateRef.current = pending;");
  const persists = create.indexOf("void savePendingLearnerCreate(secureKeyValueStore, userId, pending ? serializePendingLearnerCreate(pending) : null);");
  assert.ok(sets > 0 && persists > sets, "the stored record follows the ref: kept while uncertain, removed otherwise");
  assert.match(screen, /const abandonAddLearner = \(\) => \{\s+pendingLearnerCreateRef\.current = null;\s+void clearPendingLearnerCreate\(secureKeyValueStore, userId\);\s+onCancel\(\);\s+\};/);
  assert.match(screen, /<Pressable onPress=\{abandonAddLearner\} testID="onboarding-maybe-later">/);
});
