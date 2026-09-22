import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import path from "node:path";
import {
  PENDING_ATTEMPT_STORAGE_KEY,
  PENDING_ATTEMPT_TTL_MS,
  createKeyValuePendingAttemptStore,
} from "../../../web/src/lib/lesson-shell/pendingAttemptStore.ts";

/**
 * C04 fix 3 — the lesson-shell attempt key survives an app kill on mobile.
 *
 * The shared `useLessonSession` hook (consumed by TutorStage through the `@/`
 * alias) keeps ONE attempt key per attempt; after a lost answer response the
 * resubmission of the same work must go out under the SAME key so the server
 * replays the committed verdict instead of scoring attempt #2. React Native
 * has no localStorage, so TutorStage injects a SecureStore-backed
 * `pendingAttemptStore` (src/lib/pendingAttemptStore.ts). The adapter is
 * pure + storage-injected, so its behaviour is exercised HERE with a
 * SecureStore-shaped double, and the wiring is source-pinned (the mobile
 * tree is not built in this repo's node test runner).
 */

const here = path.dirname(fileURLToPath(import.meta.url));
const repo = path.resolve(here, "../../../.."); // apps/mobile/src/__tests__ → repo root
const read = (rel: string) => readFileSync(path.join(repo, rel), "utf8");

/** expo-secure-store shaped: async get/set/delete of small string values. */
function secureStoreDouble() {
  const items = new Map<string, string>();
  return {
    items,
    async getItem(key: string) {
      return items.has(key) ? (items.get(key) as string) : null;
    },
    async setItem(key: string, value: string) {
      // SecureStore caps a value at ~2 KB: the record must stay far below it.
      assert.ok(value.length < 2048, `value under SecureStore's cap (${value.length})`);
      items.set(key, value);
    },
    async removeItem(key: string) {
      items.delete(key);
    },
  };
}

const attempt = { stepId: "n3", input: '{"stepId":"n3","response":{"choiceIndex":1}}', clientEventId: "m-abc123-xyz" };

test("a lost-response attempt bound before the app is killed is read back by the relaunched app under the same key, then cleared when the verdict lands", async () => {
  const device = secureStoreDouble();
  // Process 1: the hook binds the key BEFORE the request leaves; the response is lost; the app dies.
  const beforeKill = createKeyValuePendingAttemptStore(device);
  await beforeKill.write("sess-1", attempt);
  assert.deepEqual([...device.items.keys()], [`${PENDING_ATTEMPT_STORAGE_KEY}.sess-1`]);

  // Process 2: relaunch → resume on the same step → the same work resubmits under the SAME key.
  const relaunched = createKeyValuePendingAttemptStore(device);
  assert.deepEqual(await relaunched.read("sess-1"), attempt);
  assert.equal(await relaunched.read("sess-2"), null, "other sessions remember nothing");

  // The verdict lands → the record is spent.
  await relaunched.write("sess-1", null);
  assert.equal(device.items.size, 0);
  assert.equal(await relaunched.read("sess-1"), null);
});

test("a stale record (older than the TTL) is not rebound and is forgotten; a failing native module degrades without throwing", async () => {
  let now = 1_700_000_000_000;
  const device = secureStoreDouble();
  const store = createKeyValuePendingAttemptStore(device, { now: () => now });
  await store.write("sess-1", attempt);
  now += PENDING_ATTEMPT_TTL_MS + 1;
  assert.equal(await store.read("sess-1"), null);
  assert.equal(device.items.size, 0, "stale record forgotten");

  const broken = createKeyValuePendingAttemptStore({
    getItem: async () => {
      throw new Error("SecureStore unavailable");
    },
    setItem: async () => {
      throw new Error("SecureStore unavailable");
    },
    removeItem: async () => {
      throw new Error("SecureStore unavailable");
    },
  });
  await assert.doesNotReject(() => broken.write("sess-1", attempt));
  assert.equal(await broken.read("sess-1"), null);
});

test("source pin: TutorStage injects the SecureStore-backed store into the shared hook, which declares the seam", () => {
  const binding = read("apps/mobile/src/lib/pendingAttemptStore.ts");
  assert.match(binding, /createKeyValuePendingAttemptStore\(secureKeyValueStore\)/, "bound to the device KeyValueStore the outbox uses");
  assert.match(binding, /from "\.\/secureStorage"/);
  assert.match(binding, /from "@\/lib\/lesson-shell\/pendingAttemptStore"/, "the shared adapter, by alias");

  const stage = read("apps/mobile/src/screens/TutorStage.tsx");
  assert.match(stage, /import \{ pendingAttemptStore \} from "@mobile\/lib\/pendingAttemptStore"/);
  const call = stage.slice(stage.indexOf("useLessonSession({"), stage.indexOf("});", stage.indexOf("useLessonSession({")));
  assert.match(call, /^\s*pendingAttemptStore,\s*$/m, "passed as the hook option");

  const hook = read("apps/web/src/lib/lesson-shell/useLessonSession.ts");
  assert.match(hook, /pendingAttemptStore\?: PendingAttemptStore;/, "the hook declares the injectable store");
  assert.match(hook, /await writePendingAttemptSafely\(pendingStoreRef\.current, sessionId, pendingAttemptRef\.current\)/, "bound BEFORE the answer request leaves");
  assert.match(hook, /await readPendingAttemptSafely\(pendingStoreRef\.current, sessionId\)/, "a fresh instance recalls the device record");
});
