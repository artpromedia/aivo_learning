import { test } from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
import {
  ENCODED_KEY_PREFIX,
  SECURE_STORE_KEY_RE,
  createSecureKeyValueStore,
  secureStoreKey,
  type SecureStoreLike,
} from "../lib/secureStoreKey.ts";
import { BrainCorrectionOutbox } from "../lib/brainCorrectionOutbox.ts";

/**
 * P04 — the durable stores must actually persist on a device.
 *
 * expo-secure-store 15.0.8 (package-lock.json) throws before the native call
 * for any key outside /^[\w.-]+$/; the offline outbox, lesson cache,
 * assessment-submit and brain-correction outboxes, the IEP canonical cache
 * and the Focus / lesson-lock stores all persist under "@aivo/…" keys. On
 * device every one of their reads and writes threw and was swallowed
 * (nightly 35815707186: the lesson completion card promised "saved on this
 * device" while the queue it described could not be written).
 */

const MOBILE = fileURLToPath(new URL("..", import.meta.url));
const WEB_LIB = join(MOBILE, "..", "..", "web", "src", "lib");

/** A SecureStore double with the REAL key contract (ensureValidKey). */
function strictSecureStore(): SecureStoreLike & { bag: Map<string, string> } {
  const bag = new Map<string, string>();
  const ensure = (key: string) => {
    if (typeof key !== "string" || !SECURE_STORE_KEY_RE.test(key)) {
      throw new Error(
        'Invalid key provided to SecureStore. Keys must not be empty and contain only alphanumeric characters, ".", "-", and "_".',
      );
    }
  };
  return {
    bag,
    async getItemAsync(key) {
      ensure(key);
      return bag.has(key) ? (bag.get(key) as string) : null;
    },
    async setItemAsync(key, value) {
      ensure(key);
      bag.set(key, value);
    },
    async deleteItemAsync(key) {
      ensure(key);
      bag.delete(key);
    },
  };
}

/** Every `…_KEY = "…"` literal a SecureStore-backed store persists under. */
function persistedStoreKeys(): string[] {
  const files = [
    join(WEB_LIB, "offline", "offlineOutbox.ts"),
    join(WEB_LIB, "offline", "lessonCache.ts"),
    join(MOBILE, "lib", "assessmentSubmitOutbox.ts"),
    join(MOBILE, "lib", "brainCorrectionOutbox.ts"),
    join(MOBILE, "lib", "iepCanonicalCache.ts"),
    join(MOBILE, "focus", "stores.ts"),
    join(MOBILE, "lessonLock", "LessonLockProvider.tsx"),
  ];
  const keys: string[] = [];
  for (const f of files) {
    for (const m of readFileSync(f, "utf8").matchAll(/_KEY\s*=\s*"([^"]+)"/g)) keys.push(m[1] as string);
  }
  return keys;
}

test("the defect: the raw '@aivo/…' store keys are refused by SecureStore's own key contract", async () => {
  const raw = strictSecureStore();
  const keys = persistedStoreKeys();
  assert.ok(keys.includes("@aivo/outbox") && keys.includes("@aivo/lesson_cache"), `inventory: ${keys.join(", ")}`);
  const refused = keys.filter((k) => !SECURE_STORE_KEY_RE.test(k));
  assert.ok(refused.length >= 10, `refused keys: ${refused.join(", ")}`);
  await assert.rejects(() => raw.setItemAsync("@aivo/outbox", "[]"), /Invalid key provided to SecureStore/);
});

test("every persisted store key maps to a SecureStore slot, one slot per logical key", () => {
  const keys = [...new Set(persistedStoreKeys())];
  const slots = keys.map(secureStoreKey);
  for (const [i, slot] of slots.entries()) {
    assert.match(slot, SECURE_STORE_KEY_RE, `${keys[i]} → ${slot}`);
  }
  assert.equal(new Set(slots).size, keys.length, "injective over the real inventory");
});

test("keys SecureStore already accepts are UNCHANGED (existing on-device data keeps its slot)", () => {
  for (const k of [
    "aivo.accessToken",
    "aivo.lesson-shell.pending-attempt.v1",
    "aivo.nav.8f0e3c1a-0000-4000-8000-000000000001.learner",
    "aivo_locale_choice",
    "mobile.components.learnerHeader",
  ]) {
    assert.equal(secureStoreKey(k), k);
  }
});

test("the encoding is injective, including against raw keys that imitate it", () => {
  const tricky = [
    "@aivo/outbox",
    "@aivo/outbox_dlq",
    "@aivo_outbox",
    "_40_aivo_2f_outbox",
    `${ENCODED_KEY_PREFIX}_40_aivo_2f_outbox`,
    `${ENCODED_KEY_PREFIX}x`,
    "a/b",
    "a_2f_b",
    "",
    "é",
    "😀",
  ];
  const slots = tricky.map(secureStoreKey);
  for (const s of slots) assert.match(s, SECURE_STORE_KEY_RE);
  assert.equal(new Set(slots).size, tricky.length, slots.join(" | "));
});

test("a mobile-local durable queue round-trips through the adapter over the strict store (write → restart → read)", async () => {
  const device = strictSecureStore();
  const beforeRestart = new BrainCorrectionOutbox(createSecureKeyValueStore(device));
  await beforeRestart.enqueue({ learnerId: "l1", fieldPath: "supports", correctedValue: "read aloud" });
  // A fresh instance over the same device store = the app relaunched.
  const afterRestart = new BrainCorrectionOutbox(createSecureKeyValueStore(device));
  assert.equal((await afterRestart.list()).length, 1, "the queued correction survived the restart");
  for (const slot of device.bag.keys()) assert.match(slot, SECURE_STORE_KEY_RE);
});
