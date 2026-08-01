/**
 * AIVO Focus JS surface — null-safe honesty, typed errors, counts-only
 * privacy. Exercises createAivoFocusApi with (a) a missing native module
 * (Android / Expo Go / web preview) and (b) a mock native module, per the
 * lesson-lock convention of node-testing the pure layer with injected deps.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  AivoFocusError,
  createAivoFocusApi,
  type AivoFocusNativeModule,
} from "../../modules/aivo-focus/src/surface.ts";

function mockNative(
  overrides: Partial<AivoFocusNativeModule> = {},
): AivoFocusNativeModule & { calls: string[] } {
  const calls: string[] = [];
  const base: AivoFocusNativeModule = {
    getCapability: async () => {
      calls.push("getCapability");
      return {
        capability: "ios_family_controls",
        status: "setup_incomplete",
        authorization: "approved_child",
        guidedAccess: "not_configured",
        selection: { apps: 2, categories: 1, domains: 0 },
        supportsFamilyControls: true,
        lastShieldTestAt: null,
        lastShieldTestPassed: null,
      };
    },
    requestAuthorization: async (mode) => {
      calls.push(`requestAuthorization:${mode}`);
      return mode === "child" ? "approved_child" : "approved_individual";
    },
    getAuthorizationStatus: async () => {
      calls.push("getAuthorizationStatus");
      return "approved_child";
    },
    presentActivityPicker: async () => {
      calls.push("presentActivityPicker");
      return { apps: 3, categories: 2, domains: 1 };
    },
    getSelectionCounts: async () => ({ apps: 3, categories: 2, domains: 1 }),
    clearSelection: async () => {
      calls.push("clearSelection");
    },
    startShieldedInterval: async () => {
      calls.push("startShieldedInterval");
      return {
        shieldActive: true,
        scheduleActive: true,
        selection: { apps: 3, categories: 2, domains: 1 },
        deadlineEpochMs: 4102444800000,
        verifiedAt: 1700000000000,
      };
    },
    stopShieldedInterval: async () => {
      calls.push("stopShieldedInterval");
      return { shieldActive: false, scheduleActive: false, verifiedAt: 1700000000001 };
    },
    getShieldState: async () => ({ shieldActive: false, scheduleActive: false }),
    runShieldTest: async () => ({
      passed: true,
      shieldAsserted: true,
      shieldVerified: true,
      extensionResponded: true,
      checkedAt: 1700000000002,
      failureCategory: null,
    }),
    getGuidedAccessState: async () => "not_configured",
    requestSupervisedSingleAppMode: async () => ({ engaged: true, verifiedAt: 1700000000003 }),
    endSupervisedSingleAppMode: async () => ({ engaged: false, verifiedAt: 1700000000004 }),
    reconcile: async () => ({
      scheduleActive: false,
      shieldActive: false,
      deadlineEpochMs: null,
      lastIntervalStartAt: null,
      lastIntervalEndAt: null,
      lastShieldAssertAt: null,
      lastShieldClearAt: null,
      clearedExpiredShield: false,
      checkedAt: 1700000000005,
    }),
    addListener: () => ({ remove() {} }),
  };
  return Object.assign(base, overrides, { calls });
}

async function rejectsWithCode(promise: Promise<unknown>, code: string): Promise<AivoFocusError> {
  try {
    await promise;
  } catch (error) {
    assert.ok(error instanceof AivoFocusError, `expected AivoFocusError, got ${String(error)}`);
    assert.equal((error as AivoFocusError).code, code);
    return error as AivoFocusError;
  }
  throw new Error(`expected rejection with ${code}, but the promise resolved`);
}

/* ---------------- Null native (Android / Expo Go / web) ---------------- */

test("null native: queries answer honestly — never simulated success", async () => {
  const api = createAivoFocusApi(null);
  assert.equal(api.isNativeAvailable(), false);

  const capability = await api.getCapability();
  assert.equal(capability.capability, "unavailable");
  assert.equal(capability.status, "unsupported");
  assert.equal(capability.supportsFamilyControls, false);
  assert.equal(capability.selection, null);

  assert.equal(await api.getAuthorizationStatus(), "notDetermined");
  assert.equal(await api.getSelectionCounts(), null);
  assert.equal(await api.getGuidedAccessState(), "not_configured");
  assert.equal(await api.reconcile(), null);

  const shieldState = await api.getShieldState();
  assert.equal(shieldState.shieldActive, false);
  assert.equal(shieldState.source, "module_absent");
  assert.equal(shieldState.verifiedAt, null);

  // stop with no module: nothing could ever have been asserted; the result
  // says module_absent — it does NOT claim a verified clear (verifiedAt null).
  const stopped = await api.stopShieldedInterval();
  assert.equal(stopped.source, "module_absent");
  assert.equal(stopped.verifiedAt, null);
});

test("null native: every action rejects typed E_FC_UNAVAILABLE", async () => {
  const api = createAivoFocusApi(null);
  await rejectsWithCode(api.requestAuthorization("child"), "E_FC_UNAVAILABLE");
  await rejectsWithCode(api.presentActivityPicker(), "E_FC_UNAVAILABLE");
  await rejectsWithCode(
    api.startShieldedInterval({ deadlineEpochMs: Date.now() + 60_000 }),
    "E_FC_UNAVAILABLE",
  );
  await rejectsWithCode(api.runShieldTest(), "E_FC_UNAVAILABLE");
  await rejectsWithCode(api.requestSupervisedSingleAppMode(), "E_FC_UNAVAILABLE");
  await rejectsWithCode(api.endSupervisedSingleAppMode(), "E_FC_UNAVAILABLE");
});

test("null native: guided-access subscription is a working no-op", () => {
  const api = createAivoFocusApi(null);
  const sub = api.subscribeGuidedAccess(() => {
    throw new Error("must never fire without a native module");
  });
  sub.remove(); // must not throw
});

/* ------------------- Privacy: counts only, no identities ------------------- */

test("picker result is EXACTLY counts — extra native fields are stripped", async () => {
  // A buggy/over-sharing native layer tries to leak selection identities;
  // the surface must rebuild the payload field-by-field.
  const native = mockNative({
    presentActivityPicker: async () =>
      ({
        apps: 2,
        categories: 1,
        domains: 0,
        applicationIdentifiers: ["com.example.leaky"],
        rawSelection: { secret: true },
      }) as unknown as Record<string, unknown>,
  });
  const api = createAivoFocusApi(native);
  const counts = await api.presentActivityPicker();
  assert.deepEqual(counts, { apps: 2, categories: 1, domains: 0 });
});

test("shield state / capability / reconcile payloads carry no unknown fields", async () => {
  const native = mockNative({
    getShieldState: async () => ({
      shieldActive: true,
      scheduleActive: true,
      selection: { apps: 1, categories: 0, domains: 0, names: ["leak"] },
      deadlineEpochMs: 4102444800000,
      verifiedAt: 1700000000000,
      bundleIds: ["com.example.leaky"],
    }),
  });
  const api = createAivoFocusApi(native);

  const state = await api.getShieldState();
  assert.deepEqual(Object.keys(state).sort(), [
    "deadlineEpochMs",
    "scheduleActive",
    "selection",
    "shieldActive",
    "source",
    "verifiedAt",
  ]);
  assert.deepEqual(state.selection, { apps: 1, categories: 0, domains: 0 });

  const capability = await api.getCapability();
  assert.deepEqual(Object.keys(capability).sort(), [
    "authorization",
    "capability",
    "guidedAccess",
    "lastShieldTestAt",
    "lastShieldTestPassed",
    "selection",
    "status",
    "supportsFamilyControls",
  ]);

  const reconciliation = await api.reconcile();
  assert.ok(reconciliation);
  assert.deepEqual(Object.keys(reconciliation!).sort(), [
    "checkedAt",
    "clearedExpiredShield",
    "deadlineEpochMs",
    "lastIntervalEndAt",
    "lastIntervalStartAt",
    "lastShieldAssertAt",
    "lastShieldClearAt",
    "scheduleActive",
    "shieldActive",
  ]);
});

/* ------------------------- Typed error mapping ------------------------- */

test("known native error codes pass through typed", async () => {
  const native = mockNative({
    requestAuthorization: async () => {
      throw Object.assign(new Error("declined"), { code: "E_FC_DENIED" });
    },
  });
  const api = createAivoFocusApi(native);
  const error = await rejectsWithCode(api.requestAuthorization("child"), "E_FC_DENIED");
  assert.match(error.message, /declined/);
});

test("unknown native failures become E_INTERNAL with the message preserved — never swallowed", async () => {
  const native = mockNative({
    runShieldTest: async () => {
      throw Object.assign(new Error("some new native failure"), { code: "E_SOMETHING_NEW" });
    },
  });
  const api = createAivoFocusApi(native);
  const error = await rejectsWithCode(api.runShieldTest(), "E_INTERNAL");
  assert.match(error.message, /some new native failure/);
});

test("native answering outside the contract enums is a typed error, not a guess", async () => {
  const native = mockNative({
    // Raw Apple status ("approved") is NOT contract vocabulary; the surface
    // must refuse to guess child vs individual.
    getAuthorizationStatus: async () => "approved",
  });
  const api = createAivoFocusApi(native);
  await rejectsWithCode(api.getAuthorizationStatus(), "E_INTERNAL");
});

/* ------------------------ Argument validation ------------------------ */

test("startShieldedInterval validates the deadline before touching native", async () => {
  const native = mockNative();
  const api = createAivoFocusApi(native);
  await rejectsWithCode(
    api.startShieldedInterval({ deadlineEpochMs: Number.NaN }),
    "E_INVALID_ARGUMENT",
  );
  await rejectsWithCode(
    api.startShieldedInterval({ deadlineEpochMs: Date.now() - 1000 }),
    "E_INVALID_ARGUMENT",
  );
  assert.deepEqual(native.calls, []); // no native call on invalid input
});

test("requestAuthorization validates the mode", async () => {
  const api = createAivoFocusApi(mockNative());
  await rejectsWithCode(
    api.requestAuthorization("parent" as unknown as "child"),
    "E_INVALID_ARGUMENT",
  );
});

/* --------------------- Supervised Single App Mode --------------------- */

test("supervised request rejects honestly when native reports unsupervised", async () => {
  const rejecting = mockNative({
    requestSupervisedSingleAppMode: async () => {
      throw Object.assign(new Error("not supervised"), { code: "E_NOT_SUPERVISED" });
    },
  });
  await rejectsWithCode(
    createAivoFocusApi(rejecting).requestSupervisedSingleAppMode(),
    "E_NOT_SUPERVISED",
  );

  // Belt and braces: a native layer that resolves WITHOUT engaging is still
  // refused — success is only ever the OS having engaged the session.
  const lying = mockNative({
    requestSupervisedSingleAppMode: async () => ({ engaged: false, verifiedAt: 1 }),
  });
  await rejectsWithCode(
    createAivoFocusApi(lying).requestSupervisedSingleAppMode(),
    "E_NOT_SUPERVISED",
  );
});

test("supervised request resolves only on genuine OS engagement", async () => {
  const api = createAivoFocusApi(mockNative());
  const result = await api.requestSupervisedSingleAppMode();
  assert.equal(result.engaged, true);
  assert.equal(typeof result.verifiedAt, "number");
});

/* ------------------------- Guided Access events ------------------------- */

test("guided-access subscription forwards contract states and drops malformed events", () => {
  let handler: ((event: Record<string, unknown>) => void) | null = null;
  let removed = 0;
  const native = mockNative({
    addListener: (_name, listener) => {
      handler = listener;
      return {
        remove() {
          removed += 1;
        },
      };
    },
  });
  const api = createAivoFocusApi(native);
  const seen: string[] = [];
  const sub = api.subscribeGuidedAccess((state) => seen.push(state));
  assert.ok(handler);
  handler!({ state: "active", active: true });
  handler!({ state: "ended", active: false });
  handler!({ state: "banana" }); // dropped — never fabricated into a state
  handler!({});
  assert.deepEqual(seen, ["active", "ended"]);
  sub.remove();
  assert.equal(removed, 1);
});
