/**
 * P04 review round — the device's durable learner stores are OWNER-SCOPED
 * and do not outlive a sign-out.
 *
 * Once the SecureStore keys were fixed, the outbox, the lesson cache and the
 * IEP / assessment caches persist for real — on iOS in the Keychain, which
 * Maestro's `launchApp: clearState` does not clear (the repo already works
 * around that with per-flow clearKeychain). AppContext replays the outbox
 * for ANY signed-in user every 20 s, so without scoping a completion that
 * learner.alpha queued in one flow would be replayed under the NEXT flow's
 * parent bearer token. This suite drives the app's REAL `@mobile/lib/offline`
 * composition (the jest SecureStore mock is an in-memory store):
 *
 *  1. an op queued by one account is never sent under another account's
 *     credential, and nothing is sent while signed out;
 *  2. the sign-out teardown replays the signing-out account's queue once
 *     with the credential it still holds, then purges the learner-scoped
 *     stores (queue + dead letters, lesson cache, IEP cache).
 */
import * as SecureStore from "expo-secure-store";
import { queueLessonShellCompletion } from "@/lib/offline/offlineOutbox";
import { setAuthHeaderProvider } from "@/lib/api/wire/base";
import {
  beginSignOutTeardown,
  flushOutbox,
  iepCanonicalCache,
  lessonCache,
  outbox,
  setDurableAccount,
} from "@mobile/lib/offline";

type Call = { url: string; authorization: string | null };
let calls: Call[] = [];
let token = "";
const realFetch = global.fetch;

/** The device: an in-memory SecureStore (the shared jest mock persists nothing). */
const device = new Map<string, string>();

beforeEach(async () => {
  device.clear();
  (SecureStore.getItemAsync as jest.Mock).mockImplementation(async (k: string) => device.get(k) ?? null);
  (SecureStore.setItemAsync as jest.Mock).mockImplementation(async (k: string, v: string) => {
    device.set(k, v);
  });
  (SecureStore.deleteItemAsync as jest.Mock).mockImplementation(async (k: string) => {
    device.delete(k);
  });
  calls = [];
  global.fetch = jest.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, authorization: init?.headers?.Authorization ?? null });
    return { status: 200, ok: true, json: async () => ({}) } as unknown as Response;
  }) as unknown as typeof fetch;
  setAuthHeaderProvider(() => (token ? { Authorization: `Bearer ${token}` } : {}));
  setDurableAccount(null);
  await outbox.clear();
});

afterAll(() => {
  global.fetch = realFetch;
  setAuthHeaderProvider(() => ({}));
  setDurableAccount(null);
});

test("a completion queued by learner.alpha is never replayed under the next account's bearer token", async () => {
  // Flow 1: learner.alpha finishes a lesson offline; the app is killed.
  token = "alpha-token";
  setDurableAccount("learner-alpha");
  await queueLessonShellCompletion(outbox, "sess-alpha", { learnerId: "alpha", tutorSlug: "nova", mode: "lesson" });
  expect((await outbox.list())[0]?.context?.accountId).toBe("learner-alpha");

  // Relaunch before anyone signs in: nothing replays.
  token = "";
  setDurableAccount(null);
  await flushOutbox();
  expect(calls).toHaveLength(0);

  // Flow 2: a parent signs in on the same device (the Keychain kept the queue).
  token = "parent-token";
  setDurableAccount("parent-primary");
  await flushOutbox();
  // alpha's completion must not travel with the parent's credential.
  expect(calls).toHaveLength(0);
  expect(await outbox.size()).toBe(1);

  // alpha signs back in: its own completion replays under its own token.
  token = "alpha-token";
  setDurableAccount("learner-alpha");
  await flushOutbox();
  expect(calls).toEqual([
    { url: expect.stringContaining("/lesson-shell/sess-alpha/complete"), authorization: "Bearer alpha-token" },
  ]);
  expect(await outbox.size()).toBe(0);
});

test("sign-out replays the signing-out account's queue once with its still-valid credential, then purges learner data", async () => {
  token = "alpha-token";
  setDurableAccount("learner-alpha");
  // Unreachable server: the op stays queued through the replay.
  global.fetch = jest.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, authorization: init?.headers?.Authorization ?? null });
    throw new Error("offline");
  }) as unknown as typeof fetch;
  await queueLessonShellCompletion(outbox, "sess-alpha", { learnerId: "alpha", tutorSlug: "nova", mode: "lesson" });
  await lessonCache.put({ id: "sess-alpha", learnerId: "alpha", payload: { title: "Comparing fractions" } });
  await iepCanonicalCache.put({ learnerId: "alpha", kind: "learner_overview", payload: { goals: 2 } });
  expect(await lessonCache.list("alpha")).toHaveLength(1);

  // The logout path: teardown first (captures the credential), then the
  // tokens are dropped at once.
  const teardown = beginSignOutTeardown(1_000);
  token = "";
  setDurableAccount(null);
  await teardown;

  expect(calls.map((c) => c.authorization)).toEqual(["Bearer alpha-token"]);
  // The signing-out account's queue is purged, and neither prepared-lesson
  // copies nor the cached IEP read model outlive the sign-out.
  expect(await outbox.size()).toBe(0);
  expect(await outbox.deadLetters()).toEqual([]);
  expect(await lessonCache.list("alpha")).toEqual([]);
  expect(await iepCanonicalCache.get("alpha", "learner_overview")).toBeNull();
});
