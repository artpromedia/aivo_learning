/**
 * Enrollment redemption core: one-shot token persistence, denied-vs-transient
 * classification, and the auto-enroll extras lifecycle (clear on success and
 * on dead codes; keep for retry on transient failures).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  redeemEnrollmentCode,
  redeemManagedFocusEnrollmentCode,
  autoEnrollFromProvisioning,
  ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID,
  type EnrollDeps,
  type AutoEnrollDeps,
} from "../lessonLock/enrollmentCore.ts";

function fakeFetch(status: number, body?: unknown): typeof fetch {
  return (async () => ({
    status,
    json: async () => body ?? null,
  })) as unknown as typeof fetch;
}

const failingFetch: typeof fetch = (async () => {
  throw new Error("offline");
}) as unknown as typeof fetch;

function deps(fetchFn: typeof fetch, saved: Array<{ deviceId: string; enrollToken: string }> = []): EnrollDeps {
  return {
    fetchFn,
    apiBase: "https://app.test",
    identity: { serial: "PAD-1", model: "AIVO Pad 11" },
    saveCredentials: async (c) => {
      saved.push(c);
    },
  };
}

test("a 200 with token persists credentials and reports the device id", async () => {
  const saved: Array<{ deviceId: string; enrollToken: string }> = [];
  const out = await redeemEnrollmentCode("AIVO-AAAA-BBBB", deps(fakeFetch(200, { status: "success", data: { deviceId: "d1", enrollToken: "tok" } }), saved));
  assert.deepEqual(out, { ok: true, deviceId: "d1" });
  assert.deepEqual(saved, [{ deviceId: "d1", enrollToken: "tok" }]);
});

test("4xx → denied; 5xx/429/offline → network; malformed 200 → denied", async () => {
  assert.deepEqual(await redeemEnrollmentCode("c", deps(fakeFetch(403))), { ok: false, reason: "denied" });
  assert.deepEqual(await redeemEnrollmentCode("c", deps(fakeFetch(500))), { ok: false, reason: "network" });
  assert.deepEqual(await redeemEnrollmentCode("c", deps(fakeFetch(429))), { ok: false, reason: "network" });
  assert.deepEqual(await redeemEnrollmentCode("c", deps(failingFetch)), { ok: false, reason: "network" });
  assert.deepEqual(await redeemEnrollmentCode("c", deps(fakeFetch(200, { status: "success", data: {} }))), { ok: false, reason: "denied" });
});

test("a failed credential save is NOT a successful enrollment", async () => {
  const out = await redeemEnrollmentCode("c", {
    ...deps(fakeFetch(200, { status: "success", data: { deviceId: "d1", enrollToken: "tok" } })),
    saveCredentials: async () => {
      throw new Error("store full");
    },
  });
  assert.deepEqual(out, { ok: false, reason: "save_failed" });
});

function autoDeps(overrides: Partial<AutoEnrollDeps>): AutoEnrollDeps & { cleared: () => boolean } {
  let cleared = false;
  const base: AutoEnrollDeps = {
    fetchFn: fakeFetch(200, { status: "success", data: { deviceId: "d1", enrollToken: "tok" } }),
    defaultApiBase: "https://app.test",
    identity: { serial: "PAD-1" },
    saveCredentials: async () => {},
    hasCredentials: async () => false,
    getExtras: () => ({ enrollmentCode: "AIVO-AAAA-BBBB", apiBase: "https://pad.test" }),
    clearExtras: () => {
      cleared = true;
    },
    ...overrides,
  };
  return Object.assign(base, { cleared: () => cleared });
}

test("auto-enroll: success redeems via the extras' apiBase and clears them", async () => {
  let calledUrl = "";
  const d = autoDeps({
    fetchFn: (async (url: string) => {
      calledUrl = url;
      return { status: 200, json: async () => ({ status: "success", data: { deviceId: "d1", enrollToken: "tok" } }) };
    }) as unknown as typeof fetch,
  });
  assert.equal(await autoEnrollFromProvisioning(d), "enrolled");
  assert.equal(calledUrl, "https://pad.test/api/devices/enroll");
  assert.equal(d.cleared(), true);
});

test("auto-enroll: already enrolled / no extras are no-ops", async () => {
  const enrolled = autoDeps({ hasCredentials: async () => true });
  assert.equal(await autoEnrollFromProvisioning(enrolled), "already_enrolled");
  assert.equal(enrolled.cleared(), false);
  const empty = autoDeps({ getExtras: () => null });
  assert.equal(await autoEnrollFromProvisioning(empty), "no_extras");
});

test("auto-enroll: a dead code clears the extras; a transient failure keeps them for retry", async () => {
  const dead = autoDeps({ fetchFn: fakeFetch(403) });
  assert.equal(await autoEnrollFromProvisioning(dead), "denied");
  assert.equal(dead.cleared(), true);

  const offline = autoDeps({ fetchFn: failingFetch });
  assert.equal(await autoEnrollFromProvisioning(offline), "retry_later");
  assert.equal(offline.cleared(), false);
});

/* ------------------------------------------------------------------ */
/* Managed Android Focus enrollment (the /api/devices/focus/enroll door) */
/* ------------------------------------------------------------------ */

type Call = { url: string; body: Record<string, unknown> };

function recordingFetch(status: number, body: unknown, calls: Call[]): typeof fetch {
  return (async (url: string, init: { body: string }) => {
    calls.push({ url, body: JSON.parse(init.body) as Record<string, unknown> });
    return { status, json: async () => body };
  }) as unknown as typeof fetch;
}

test("managed Focus redeem: posts action=redeem with Device Owner state and stores the device token as the enrollment token", async () => {
  const calls: Call[] = [];
  const saved: Array<{ deviceId: string; enrollToken: string }> = [];
  const out = await redeemManagedFocusEnrollmentCode("AIVO-AAAA-BBBB", {
    ...deps(
      recordingFetch(200, { status: "success", data: { deviceId: "d9", deviceToken: "aivomgd_tok", capability: "managed_android_lock_task" } }, calls),
      saved,
    ),
    isDeviceOwner: true,
  });
  assert.deepEqual(out, { ok: true, deviceId: "d9" });
  assert.equal(calls.length, 1);
  assert.equal(calls[0].url, "https://app.test/api/devices/focus/enroll");
  assert.deepEqual(calls[0].body, {
    action: "redeem",
    code: "AIVO-AAAA-BBBB",
    serial: "PAD-1",
    model: "AIVO Pad 11",
    isDeviceOwner: true,
  });
  assert.deepEqual(saved, [{ deviceId: "d9", enrollToken: "aivomgd_tok" }]);
});

test("managed Focus redeem: server refusals are denied, transient failures are network, a response without a token is denied", async () => {
  const base = deps(fakeFetch(200));
  // 409 DEVICE_OWNER_REQUIRED and 403 MANAGED_ANDROID_DISABLED / ENROLLMENT_DENIED.
  for (const status of [409, 403]) {
    const out = await redeemManagedFocusEnrollmentCode("X", { ...base, fetchFn: fakeFetch(status), isDeviceOwner: false });
    assert.deepEqual(out, { ok: false, reason: "denied" });
  }
  for (const status of [500, 429]) {
    const out = await redeemManagedFocusEnrollmentCode("X", { ...base, fetchFn: fakeFetch(status), isDeviceOwner: true });
    assert.deepEqual(out, { ok: false, reason: "network" });
  }
  assert.deepEqual(
    await redeemManagedFocusEnrollmentCode("X", { ...base, fetchFn: failingFetch, isDeviceOwner: true }),
    { ok: false, reason: "network" },
  );
  // The Pad door's shape (enrollToken) is not accepted as a managed Focus answer.
  assert.deepEqual(
    await redeemManagedFocusEnrollmentCode("X", {
      ...base,
      fetchFn: fakeFetch(200, { status: "success", data: { deviceId: "d1", enrollToken: "tok" } }),
      isDeviceOwner: true,
    }),
    { ok: false, reason: "denied" },
  );
});

test("auto-enroll: a focus_managed_android code goes to the Focus door with the native Device Owner state", async () => {
  const calls: Call[] = [];
  const d = autoDeps({
    fetchFn: recordingFetch(200, { status: "success", data: { deviceId: "d9", deviceToken: "aivomgd_tok" } }, calls),
    getExtras: () => ({
      enrollmentCode: "AIVO-AAAA-BBBB",
      apiBase: "https://pad.test",
      enrollmentKind: ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID,
    }),
    isDeviceOwner: () => true,
  });
  assert.equal(await autoEnrollFromProvisioning(d), "enrolled");
  assert.equal(calls[0].url, "https://pad.test/api/devices/focus/enroll");
  assert.equal(calls[0].body.isDeviceOwner, true);
  assert.equal(d.cleared(), true);
});

test("auto-enroll: without a Device Owner reading a managed Focus code reports false, and the refusal clears the extras", async () => {
  const calls: Call[] = [];
  const d = autoDeps({
    fetchFn: recordingFetch(409, { status: "error" }, calls),
    getExtras: () => ({
      enrollmentCode: "AIVO-AAAA-BBBB",
      apiBase: "",
      enrollmentKind: ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID,
    }),
  });
  assert.equal(await autoEnrollFromProvisioning(d), "denied");
  assert.equal(calls[0].url, "https://app.test/api/devices/focus/enroll");
  assert.equal(calls[0].body.isDeviceOwner, false);
  assert.equal(d.cleared(), true);
});

test("auto-enroll: an empty kind is the Pad door; an unknown kind sends nothing and keeps the extras", async () => {
  const padCalls: Call[] = [];
  const pad = autoDeps({
    fetchFn: recordingFetch(200, { status: "success", data: { deviceId: "d1", enrollToken: "tok" } }, padCalls),
    getExtras: () => ({ enrollmentCode: "AIVO-AAAA-BBBB", apiBase: "https://pad.test", enrollmentKind: "" }),
  });
  assert.equal(await autoEnrollFromProvisioning(pad), "enrolled");
  assert.equal(padCalls[0].url, "https://pad.test/api/devices/enroll");
  assert.equal("action" in padCalls[0].body, false);

  const unknownCalls: Call[] = [];
  const unknown = autoDeps({
    fetchFn: recordingFetch(200, { status: "success", data: { deviceId: "d1", enrollToken: "tok" } }, unknownCalls),
    getExtras: () => ({ enrollmentCode: "AIVO-AAAA-BBBB", apiBase: "https://pad.test", enrollmentKind: "some_future_kind" }),
  });
  assert.equal(await autoEnrollFromProvisioning(unknown), "retry_later");
  assert.equal(unknownCalls.length, 0);
  assert.equal(unknown.cleared(), false);
});
