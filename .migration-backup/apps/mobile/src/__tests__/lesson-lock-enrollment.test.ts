/**
 * Enrollment redemption core: one-shot token persistence, denied-vs-transient
 * classification, and the auto-enroll extras lifecycle (clear on success and
 * on dead codes; keep for retry on transient failures).
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  redeemEnrollmentCode,
  autoEnrollFromProvisioning,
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
