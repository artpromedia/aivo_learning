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
 *     stores (queue + dead letters, lesson cache, IEP cache);
 *  3. an offline assessment SUBMIT / profile CORRECTION — which the UI
 *     promised to send ("Saved on this device … sent automatically") and
 *     which nothing server-side can finish — SURVIVES a sign-out made while
 *     still offline (the parent → child PIN hand-off), is never shown to or
 *     replayed under another account (nor after an auth-level forced
 *     sign-out that skips the teardown), and is sent under its own
 *     account's credential as soon as that account signs in again.
 */
// jest-expo's automatic expo-crypto mock returns undefined from randomUUID(),
// so getOrCreateOfflineDeviceId() never produced a device id and the sign-out
// teardown skipped the grant notification at its "no device id" guard. The
// offline test below needs a real id; the module's other exports stay real
// (the stage journal uses digestStringAsync).
jest.mock("expo-crypto", () => ({
  ...jest.requireActual("expo-crypto"),
  randomUUID: jest.fn(() => "0f8fad5b-d9cb-469f-a165-70867728950e"),
}));

import * as SecureStore from "expo-secure-store";
import { queueLessonShellCompletion } from "@/lib/offline/offlineOutbox";
import { setAuthHeaderProvider } from "@/lib/api/wire/base";
import {
  assessmentSubmitOutbox,
  beginSignOutTeardown,
  brainCorrectionOutbox,
  flushAccountDurableQueues,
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

/** The device is offline: every request fails before reaching a server. */
function goOffline() {
  global.fetch = jest.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, authorization: init?.headers?.Authorization ?? null });
    throw new Error("offline");
  }) as unknown as typeof fetch;
}

function goOnline() {
  global.fetch = jest.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, authorization: init?.headers?.Authorization ?? null });
    return { status: 200, ok: true, json: async () => ({}) } as unknown as Response;
  }) as unknown as typeof fetch;
}

test("an offline assessment submit and profile correction survive a sign-out made while offline, stay invisible to the next account, and are sent under their own account when it returns", async () => {
  // The parent finishes the child's assessment and files a profile
  // correction with no connection: the UI says "Saved on this device … will
  // be sent automatically".
  token = "parent-a-token";
  setDurableAccount("parent-a");
  goOffline();
  await assessmentSubmitOutbox.enqueue({ learnerId: "kid", relationship: "parent" });
  await brainCorrectionOutbox.enqueue({ learnerId: "kid", fieldPath: "learning.pace", correctedValue: "steady" });
  expect(await assessmentSubmitOutbox.pending("kid")).toMatchObject({ learnerId: "kid", accountId: "parent-a" });

  // Household hand-off while still offline: the parent signs out (the
  // bounded replay cannot reach the server), then the child signs in by PIN.
  const teardown = beginSignOutTeardown(200);
  token = "";
  setDurableAccount(null);
  await teardown;
  expect(calls.map((c) => c.authorization)).toEqual(["Bearer parent-a-token", "Bearer parent-a-token"]);
  // The promised work is still on the device…
  expect(await assessmentSubmitOutbox.list()).toHaveLength(1);
  expect(await brainCorrectionOutbox.list()).toHaveLength(1);

  // …but the child's (and a co-parent's) session neither sees nor sends it.
  calls = [];
  goOnline();
  for (const [acct, tok] of [["learner-kid", "kid-token"], ["parent-b", "parent-b-token"]] as const) {
    token = tok;
    setDurableAccount(acct);
    await flushAccountDurableQueues();
    expect(await assessmentSubmitOutbox.pending("kid")).toBeNull();
    expect(await brainCorrectionOutbox.pendingForLearner("kid")).toEqual([]);
  }
  expect(calls).toEqual([]);

  // The parent signs back in (back online): both go out under THEIR token.
  token = "parent-a-token";
  setDurableAccount("parent-a");
  await flushAccountDurableQueues();
  expect(calls).toHaveLength(2);
  expect(calls).toEqual(
    expect.arrayContaining([
      { url: expect.stringContaining("/api/assessments/kid/submit"), authorization: "Bearer parent-a-token" },
      { url: expect.stringContaining("/api/family/learners/kid/brain/corrections"), authorization: "Bearer parent-a-token" },
    ]),
  );
  expect(await assessmentSubmitOutbox.list()).toEqual([]);
  expect(await brainCorrectionOutbox.list()).toEqual([]);
});

test("an auth-level forced sign-out (no teardown) never lets the next account replay another account's queued submit", async () => {
  token = "parent-a-token";
  setDurableAccount("parent-a");
  goOffline();
  await assessmentSubmitOutbox.enqueue({ learnerId: "kid", relationship: "parent" });
  // auth.ts signOut() on a dead refresh token: tokens gone, no teardown ran.
  token = "";
  setDurableAccount(null);
  calls = [];
  goOnline();
  await flushAccountDurableQueues();
  expect(calls).toEqual([]);
  token = "parent-b-token";
  setDurableAccount("parent-b");
  await flushAccountDurableQueues();
  expect(calls).toEqual([]);
  expect(await assessmentSubmitOutbox.list()).toHaveLength(1);
});

test("sign-out drops only what can never be delivered: unowned entries and the account's dead letters", async () => {
  // An entry no account owns (queued without a signed-in owner) and a dead
  // letter the server already refused permanently.
  setDurableAccount(null);
  await assessmentSubmitOutbox.enqueue({ learnerId: "orphan", relationship: "parent" });
  token = "parent-a-token";
  setDurableAccount("parent-a");
  global.fetch = jest.fn(async (url: string, init?: { headers?: Record<string, string> }) => {
    calls.push({ url, authorization: init?.headers?.Authorization ?? null });
    return { status: 403, ok: false, json: async () => ({}) } as unknown as Response;
  }) as unknown as typeof fetch;
  await brainCorrectionOutbox.enqueue({ learnerId: "kid", fieldPath: "learning.pace", correctedValue: "steady" });
  for (let i = 0; i < 5; i++) await flushAccountDurableQueues();
  expect(await brainCorrectionOutbox.deadLetters()).toHaveLength(1);
  goOffline();
  await assessmentSubmitOutbox.enqueue({ learnerId: "kid", relationship: "parent" });

  const teardown = beginSignOutTeardown(200);
  token = "";
  setDurableAccount(null);
  await teardown;
  expect((await assessmentSubmitOutbox.list()).map((q) => [q.learnerId, q.accountId])).toEqual([["kid", "parent-a"]]);
  expect(await brainCorrectionOutbox.deadLetters()).toEqual([]);
});

test("sign-out notifies POST /api/learning/offline/grants/:id/remove before purging local offline package records", async () => {
  const AsyncStorage = require("@react-native-async-storage/async-storage").default;
  const { offlinePackageStore, getOrCreateOfflineDeviceId } = require("@mobile/lib/learning-experience/persistence");
  const asyncStore = new Map<string, string>();
  (AsyncStorage.getItem as jest.Mock).mockImplementation(async (k: string) => asyncStore.get(k) ?? null);
  (AsyncStorage.setItem as jest.Mock).mockImplementation(async (k: string, v: string) => { asyncStore.set(k, v); });
  (AsyncStorage.removeItem as jest.Mock).mockImplementation(async (k: string) => { asyncStore.delete(k); });
  (AsyncStorage.getAllKeys as jest.Mock).mockImplementation(async () => [...asyncStore.keys()]);
  (AsyncStorage.multiGet as jest.Mock).mockImplementation(async (keys: string[]) => keys.map((k) => [k, asyncStore.get(k) ?? null]));
  (AsyncStorage.multiRemove as jest.Mock).mockImplementation(async (keys: string[]) => { keys.forEach((k) => asyncStore.delete(k)); });

  token = "learner-alpha-token";
  setDurableAccount("learner-alpha");
  const deviceId = await getOrCreateOfflineDeviceId();
  await offlinePackageStore.put({
    accountId: "learner-alpha",
    packageId: "pkg-fractions",
    version: "1",
    manifest: {
      contract: "offline-manifest/v1",
      grantId: "grant-alpha-1",
      packageId: "pkg-fractions",
      packageVersion: 1,
      accountUserId: "learner-alpha",
      learnerId: "learner-alpha",
      notAfter: "2026-12-01T00:00:00.000Z",
      serverTime: "2026-11-17T00:00:00.000Z",
      assets: [],
      policy: { maxOfflineHours: 72, allowSkewSeconds: 300 },
      signature: { keyId: "k1", algorithm: "Ed25519", value: "sig" },
    },
    assetUrls: {},
    status: { state: "ready" },
    files: {},
    lastAuthorizedAt: "2026-11-17T00:00:00.000Z",
    grantStatus: "ready",
  });

  const bodies: Array<{ url: string; body: string | null }> = [];
  global.fetch = jest.fn(async (url: string, init?: { headers?: Record<string, string>; body?: string }) => {
    calls.push({ url, authorization: init?.headers?.Authorization ?? null });
    bodies.push({ url, body: init?.body ?? null });
    return { status: 200, ok: true, json: async () => ({}) } as unknown as Response;
  }) as unknown as typeof fetch;

  const teardown = beginSignOutTeardown(1_000);
  token = "";
  setDurableAccount(null);
  await teardown;

  expect(calls).toContainEqual({
    url: expect.stringContaining("/api/bff/learning/api/learning/offline/grants/grant-alpha-1/remove"),
    authorization: "Bearer learner-alpha-token",
  });
  expect(bodies).toContainEqual({
    url: expect.stringContaining("/offline/grants/grant-alpha-1/remove"),
    body: JSON.stringify({ deviceId }),
  });
  expect(await offlinePackageStore.list("learner-alpha")).toEqual([]);
});

test("lastLessonRewards scopes cached rewards by (accountId, learnerId, sessionId) and clears on sign-out", () => {
  const { rememberLessonRewards, lastLessonRewards, clearLessonRewards } = require("@mobile/lib/lastLessonRewards");
  clearLessonRewards();
  rememberLessonRewards(
    { accountId: "family-1", learnerId: "child-a", sessionId: "sess-a1" },
    { xpAwarded: 25, totalXp: 125, level: 2, xpForNext: 75, newBadges: ["Explorer"] },
  );

  // Exact learner & session reads the award:
  expect(lastLessonRewards({ accountId: "family-1", learnerId: "child-a", sessionId: "sess-a1" })?.xpAwarded).toBe(25);
  expect(lastLessonRewards({ accountId: "family-1", learnerId: "child-a" })?.xpAwarded).toBe(25);

  // Sibling on the same shared family tablet never sees child-a's award:
  expect(lastLessonRewards({ accountId: "family-1", learnerId: "child-b" })).toBeNull();
  // Different session id never sees stale session's award:
  expect(lastLessonRewards({ accountId: "family-1", learnerId: "child-a", sessionId: "sess-a2" })).toBeNull();
  // Different account never sees it:
  expect(lastLessonRewards({ accountId: "family-2", learnerId: "child-a", sessionId: "sess-a1" })).toBeNull();

  // Account switch clears previous account's cached rewards:
  setDurableAccount("family-1");
  setDurableAccount("family-2");
  expect(lastLessonRewards({ accountId: "family-1", learnerId: "child-a", sessionId: "sess-a1" })).toBeNull();
});

