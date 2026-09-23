/**
 * P04 — the lesson-completion queue is durable ON THE DEVICE.
 *
 * The shared OfflineOutbox (apps/web/src/lib/offline/offlineOutbox.ts)
 * persists under "@aivo/outbox"; expo-secure-store refuses that key
 * (ensureValidKey, /^[\w.-]+$/), so before the adapter encoded keys every
 * enqueue / size / flush threw on a device and TutorStage's `.catch(() => {})`
 * hid it — the completion it claimed to have queued never existed. The jest
 * setup's permissive SecureStore mock is why no suite noticed; this suite
 * drives the REAL outbox through the REAL adapter factory over a double that
 * enforces SecureStore's own key contract.
 */
import { OfflineOutbox, queueLessonShellCompletion } from "@/lib/offline/offlineOutbox";
import * as SecureStore from "expo-secure-store";
import {
  SECURE_STORE_KEY_RE,
  createSecureKeyValueStore,
  type SecureStoreLike,
} from "@mobile/lib/secureStoreKey";
import { secureKeyValueStore } from "@mobile/lib/secureStorage";

function strictSecureStore(): SecureStoreLike & { bag: Map<string, string> } {
  const bag = new Map<string, string>();
  const ensure = (key: string) => {
    if (!SECURE_STORE_KEY_RE.test(key)) {
      throw new Error("Invalid key provided to SecureStore. Keys must not be empty and contain only alphanumeric characters, \".\", \"-\", and \"_\".");
    }
  };
  return {
    bag,
    getItemAsync: async (k) => { ensure(k); return bag.has(k) ? (bag.get(k) as string) : null; },
    setItemAsync: async (k, v) => { ensure(k); bag.set(k, v); },
    deleteItemAsync: async (k) => { ensure(k); bag.delete(k); },
  };
}

const identityAdapter = (s: SecureStoreLike) => ({
  getItem: (k: string) => s.getItemAsync(k),
  setItem: (k: string, v: string) => s.setItemAsync(k, v),
  removeItem: (k: string) => s.deleteItemAsync(k),
});

test("before: an identity-keyed adapter cannot hold the completion queue at all", async () => {
  const outbox = new OfflineOutbox(identityAdapter(strictSecureStore()));
  await expect(queueLessonShellCompletion(outbox, "sess-1")).rejects.toThrow(/Invalid key provided to SecureStore/);
  await expect(outbox.size()).rejects.toThrow(/Invalid key/);
});

test("the queued completion is written, survives a relaunch, and flushes exactly once", async () => {
  const device = strictSecureStore();
  const outbox = new OfflineOutbox(createSecureKeyValueStore(device));
  await queueLessonShellCompletion(outbox, "sess-1");
  await queueLessonShellCompletion(outbox, "sess-1"); // idempotent enqueue (double tap)
  expect(await outbox.size()).toBe(1);

  // Relaunch: a new outbox over the same device store sees the intent.
  const relaunched = new OfflineOutbox(createSecureKeyValueStore(device));
  const [op] = await relaunched.list();
  expect(op?.id).toBe("lessonshell-complete:sess-1");
  expect(op?.endpoint).toBe("/api/bff/learning/api/learning/lesson-shell/sess-1/complete");

  const calls: Array<{ url: string; key: string | null }> = [];
  const fetchFn = (async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, key: init?.headers?.["Idempotency-Key"] ?? null });
    return { status: 200 } as Response;
  }) as unknown as typeof fetch;
  const res = await relaunched.flush({ fetchFn, apiBase: "https://api.test" });
  expect(res).toEqual({ sent: 1, kept: 0, deadLettered: 0 });
  expect(calls).toEqual([
    { url: "https://api.test/api/bff/learning/api/learning/lesson-shell/sess-1/complete", key: "lessonshell-complete:sess-1" },
  ]);
  expect(await relaunched.size()).toBe(0);
  for (const slot of device.bag.keys()) expect(slot).toMatch(SECURE_STORE_KEY_RE);
});

test("the app's secureKeyValueStore only ever hands SecureStore keys it accepts", async () => {
  const set = SecureStore.setItemAsync as jest.Mock;
  set.mockClear();
  await secureKeyValueStore.setItem("@aivo/outbox", "[]");
  await secureKeyValueStore.setItem("aivo.lesson-shell.pending-attempt.v1", "{}");
  const keys = set.mock.calls.map((c) => c[0] as string);
  expect(keys).toHaveLength(2);
  for (const k of keys) expect(k).toMatch(SECURE_STORE_KEY_RE);
  // Keys SecureStore already accepted keep their slot (no data migration).
  expect(keys[1]).toBe("aivo.lesson-shell.pending-attempt.v1");
});
