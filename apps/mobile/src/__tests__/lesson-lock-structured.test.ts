/**
 * Lesson Lock structured core (AIVO Focus, Phase 12) — the pure JS layer
 * over the native Android module. Exercises: contract enum alignment,
 * NONE/PINNED/LOCKED mapping, OS-verified engage/release honesty (a native
 * success claim never survives a contradicting queried state), typed release
 * errors, null-native honest unavailability, stale-native degradation, and
 * legacy API compatibility. DI per the house pattern: a fake native module
 * is injected into the *With functions.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  ANDROID_LOCK_TASK_MODE_STATES,
  FOCUS_CAPABILITY_VALUES,
  LessonLockReleaseError,
  engageFocusWith,
  engagedCapabilityFor,
  getCapabilitySnapshotWith,
  getLockStateWith,
  inferRequestedMode,
  normalizeLockStateEvent,
  normalizeLockTaskModeState,
  offeredCapabilityFor,
  recordFocusTestResultWith,
  reconcileNativeSessionWith,
  releaseFocusWith,
  startLessonLockWith,
  stateSatisfiesRequest,
  stopLessonLockWith,
  verifyManagedProvisioningWith,
  type FocusCapability,
  type LessonLockNativeModule,
} from "../../modules/lesson-lock/core.ts";
import {
  FOCUS_CAPABILITIES,
  type AndroidLockTaskModeState,
  type FocusCapability as ContractFocusCapability,
} from "../../../../packages/focus-contract/src/capability.ts";

/* ------------------------------------------------------------------ */
/* Fakes                                                               */
/* ------------------------------------------------------------------ */

function rawEngage(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    requestedMode: "android_screen_pinning",
    isDeviceOwner: false,
    lockTaskModeState: "LOCK_TASK_MODE_PINNED",
    verified: true,
    capability: "android_screen_pinning",
    errorCode: null,
    recoverable: false,
    timestampMs: 1723000000000,
    deviceIdentity: { serial: "PAD-1", model: "AIVO Pad 11" },
    androidVersion: "14 (SDK 34)",
    appBuild: "1.0.0 (42)",
    aivoosVersion: null,
    ...overrides,
  };
}

function rawRelease(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    released: true,
    lockTaskModeState: "LOCK_TASK_MODE_NONE",
    verified: true,
    errorCode: null,
    recoverable: false,
    timestampMs: 1723000000001,
    ...overrides,
  };
}

function fakeNative(overrides: Partial<LessonLockNativeModule> = {}): LessonLockNativeModule {
  return {
    isDeviceOwner: () => false,
    isLockTaskActive: () => false,
    startLessonLock: async () => "screen_pinning",
    stopLessonLock: async () => {},
    getProvisioningExtras: () => null,
    clearProvisioningExtras: () => {},
    getDeviceIdentity: () => ({ serial: "PAD-1", model: "AIVO Pad 11" }),
    engageFocus: async () => rawEngage(),
    releaseFocus: async () => rawRelease(),
    getLockState: () => ({
      isDeviceOwner: false,
      lockTaskModeState: "LOCK_TASK_MODE_NONE",
      capability: "android_screen_pinning",
    }),
    verifyManagedProvisioning: () => ({
      isDeviceOwner: false,
      adminComponent: "com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver",
      lockTaskPermitted: false,
    }),
    ...overrides,
  };
}

function codedError(code: string, message: string): Error {
  return Object.assign(new Error(message), { code });
}

/* ------------------------------------------------------------------ */
/* Contract alignment                                                  */
/* ------------------------------------------------------------------ */

test("capability strings align string-for-string with @aivo/focus-contract", () => {
  assert.deepEqual([...FOCUS_CAPABILITY_VALUES], [...FOCUS_CAPABILITIES]);
  // Type-level cross-assignability (compile-time guarantee, both directions).
  const toContract: ContractFocusCapability = "in_app_focus_only" satisfies FocusCapability;
  const fromContract: FocusCapability = "aivoos_verified" satisfies ContractFocusCapability;
  assert.ok(toContract && fromContract);
});

test("lock-task mode states match ActivityManager's three states exactly", () => {
  const expected: AndroidLockTaskModeState[] = [
    "LOCK_TASK_MODE_NONE",
    "LOCK_TASK_MODE_PINNED",
    "LOCK_TASK_MODE_LOCKED",
  ];
  assert.deepEqual([...ANDROID_LOCK_TASK_MODE_STATES], expected);
  for (const state of expected) {
    assert.equal(normalizeLockTaskModeState(state), state);
  }
  assert.equal(normalizeLockTaskModeState("LOCK_TASK_MODE_BANANA"), null);
  assert.equal(normalizeLockTaskModeState(2), null);
  assert.equal(normalizeLockTaskModeState(undefined), null);
});

/* ------------------------------------------------------------------ */
/* NONE / PINNED / LOCKED mapping                                      */
/* ------------------------------------------------------------------ */

test("engaged capability mapping: LOCKED→managed, PINNED→pinning, NONE/unknown→in-app", () => {
  assert.equal(engagedCapabilityFor("LOCK_TASK_MODE_LOCKED"), "managed_android_lock_task");
  assert.equal(engagedCapabilityFor("LOCK_TASK_MODE_PINNED"), "android_screen_pinning");
  assert.equal(engagedCapabilityFor("LOCK_TASK_MODE_NONE"), "in_app_focus_only");
  assert.equal(engagedCapabilityFor(null), "in_app_focus_only");
});

test("offered capability: engaged state wins; idle falls back to the device tier", () => {
  // PINNED is NEVER presented as the managed/locked tier — even for a device owner.
  assert.equal(offeredCapabilityFor("LOCK_TASK_MODE_PINNED", true), "android_screen_pinning");
  assert.equal(offeredCapabilityFor("LOCK_TASK_MODE_LOCKED", true), "managed_android_lock_task");
  assert.equal(offeredCapabilityFor("LOCK_TASK_MODE_NONE", true), "managed_android_lock_task");
  assert.equal(offeredCapabilityFor("LOCK_TASK_MODE_NONE", false), "android_screen_pinning");
});

test("a managed/AivoOS request is satisfied ONLY by LOCKED — never by PINNED", () => {
  assert.equal(stateSatisfiesRequest("managed_android_lock_task", "LOCK_TASK_MODE_LOCKED"), true);
  assert.equal(stateSatisfiesRequest("managed_android_lock_task", "LOCK_TASK_MODE_PINNED"), false);
  assert.equal(stateSatisfiesRequest("aivoos_verified", "LOCK_TASK_MODE_PINNED"), false);
  assert.equal(stateSatisfiesRequest("android_screen_pinning", "LOCK_TASK_MODE_PINNED"), true);
  assert.equal(stateSatisfiesRequest("android_screen_pinning", "LOCK_TASK_MODE_LOCKED"), true);
  assert.equal(stateSatisfiesRequest("android_screen_pinning", "LOCK_TASK_MODE_NONE"), false);
  assert.equal(stateSatisfiesRequest("managed_android_lock_task", null), false);
});

/* ------------------------------------------------------------------ */
/* Structured engage                                                   */
/* ------------------------------------------------------------------ */

test("device owner + LOCKED verifies as managed_android_lock_task", async () => {
  const native = fakeNative({
    isDeviceOwner: () => true,
    engageFocus: async () =>
      rawEngage({
        isDeviceOwner: true,
        lockTaskModeState: "LOCK_TASK_MODE_LOCKED",
        capability: "managed_android_lock_task",
        aivoosVersion: "aivoos-2.4.1",
      }),
  });
  const result = await engageFocusWith(native, "managed_android_lock_task");
  assert.equal(result.verified, true);
  assert.equal(result.capability, "managed_android_lock_task");
  assert.equal(result.lockTaskModeState, "LOCK_TASK_MODE_LOCKED");
  assert.equal(result.errorCode, null);
  assert.equal(result.recoverable, false);
  assert.equal(result.isDeviceOwner, true);
  assert.equal(result.aivoosVersion, "aivoos-2.4.1");
  assert.deepEqual(result.deviceIdentity, { serial: "PAD-1", model: "AIVO Pad 11" });
});

test("unmanaged + PINNED verifies as android_screen_pinning", async () => {
  const result = await engageFocusWith(fakeNative(), "android_screen_pinning");
  assert.equal(result.verified, true);
  assert.equal(result.capability, "android_screen_pinning");
  assert.equal(result.errorCode, null);
});

test("engage resolves but state is NONE → verified:false, in_app_focus_only, verify error", async () => {
  // The native layer LIES (claims verified) — the JS layer recomputes from
  // the queried state and refuses to propagate the claim.
  const native = fakeNative({
    engageFocus: async () =>
      rawEngage({
        lockTaskModeState: "LOCK_TASK_MODE_NONE",
        verified: true,
        capability: "android_screen_pinning",
        errorCode: null,
      }),
  });
  const result = await engageFocusWith(native, "android_screen_pinning");
  assert.equal(result.verified, false);
  assert.equal(result.capability, "in_app_focus_only");
  assert.equal(result.errorCode, "E_LOCK_VERIFY_FAILED");
  assert.equal(result.recoverable, true);
});

test("PINNED never satisfies a managed request and never reports the managed capability", async () => {
  const native = fakeNative({
    engageFocus: async () =>
      rawEngage({
        isDeviceOwner: true,
        lockTaskModeState: "LOCK_TASK_MODE_PINNED",
        verified: true,
        capability: "managed_android_lock_task", // native over-claim
      }),
  });
  const result = await engageFocusWith(native, "managed_android_lock_task");
  assert.equal(result.verified, false);
  assert.equal(result.capability, "android_screen_pinning");
  assert.equal(result.errorCode, "E_LOCK_VERIFY_FAILED");
});

test("engage rejection maps to in_app_focus_only with the typed native code preserved", async () => {
  const native = fakeNative({
    engageFocus: async () => {
      throw codedError("E_NO_ACTIVITY", "Lesson Lock needs a foreground activity");
    },
  });
  const result = await engageFocusWith(native, "android_screen_pinning");
  assert.equal(result.verified, false);
  assert.equal(result.capability, "in_app_focus_only");
  assert.equal(result.errorCode, "E_NO_ACTIVITY");
  assert.equal(result.recoverable, true);

  const start = fakeNative({
    engageFocus: async () => {
      throw codedError("E_LESSON_LOCK_START", "boom");
    },
  });
  assert.equal((await engageFocusWith(start, "android_screen_pinning")).errorCode, "E_LESSON_LOCK_START");

  // Unknown codes fall back to the preserved legacy start code.
  const weird = fakeNative({
    engageFocus: async () => {
      throw new Error("no code at all");
    },
  });
  assert.equal((await engageFocusWith(weird, "android_screen_pinning")).errorCode, "E_LESSON_LOCK_START");
});

test("no native module → honest { capability: 'unavailable', verified: false }", async () => {
  const result = await engageFocusWith(null);
  assert.equal(result.capability, "unavailable");
  assert.equal(result.verified, false);
  assert.equal(result.errorCode, "E_MODULE_ABSENT");
  assert.equal(result.recoverable, false);
  assert.equal(result.lockTaskModeState, null);
  assert.equal(result.deviceIdentity, null);
});

test("stale native binary (no engageFocus) degrades honestly to in_app_focus_only", async () => {
  const native = fakeNative({ isDeviceOwner: () => true });
  delete (native as Record<string, unknown>).engageFocus;
  const result = await engageFocusWith(native, "managed_android_lock_task");
  assert.equal(result.capability, "in_app_focus_only");
  assert.equal(result.verified, false);
  assert.equal(result.errorCode, "E_MODULE_ABSENT");
  assert.equal(result.isDeviceOwner, true);
});

/* ------------------------------------------------------------------ */
/* Structured release                                                  */
/* ------------------------------------------------------------------ */

test("release success: verified when the OS reports NONE", async () => {
  const result = await releaseFocusWith(fakeNative());
  assert.equal(result.released, true);
  assert.equal(result.verified, true);
  assert.equal(result.lockTaskModeState, "LOCK_TASK_MODE_NONE");
  assert.equal(result.errorCode, null);
  assert.equal(result.recoverable, false);
});

test("release throws → typed LessonLockReleaseError with the native code preserved", async () => {
  const native = fakeNative({
    releaseFocus: async () => {
      throw codedError("E_LESSON_LOCK_STOP", "stopLockTask blew up");
    },
  });
  await assert.rejects(
    () => releaseFocusWith(native),
    (err: unknown) => {
      assert.ok(err instanceof LessonLockReleaseError);
      assert.equal(err.code, "E_LESSON_LOCK_STOP");
      return true;
    },
  );
  // Codeless throw → falls back to the preserved legacy stop code.
  const bare = fakeNative({
    releaseFocus: async () => {
      throw new Error("???");
    },
  });
  await assert.rejects(
    () => releaseFocusWith(bare),
    (err: unknown) => err instanceof LessonLockReleaseError && err.code === "E_LESSON_LOCK_STOP",
  );
});

test("release resolves but the lock is still active → verified:false (caller sees the truth)", async () => {
  const native = fakeNative({
    releaseFocus: async () =>
      rawRelease({
        released: true,
        verified: true, // native over-claim — must not survive
        lockTaskModeState: "LOCK_TASK_MODE_PINNED",
      }),
  });
  const result = await releaseFocusWith(native);
  assert.equal(result.released, true);
  assert.equal(result.verified, false);
  assert.equal(result.lockTaskModeState, "LOCK_TASK_MODE_PINNED");
  assert.equal(result.errorCode, "E_RELEASE_VERIFY_FAILED");
  assert.equal(result.recoverable, true);
});

test("release with no native module: released but explicitly NOT verified", async () => {
  const result = await releaseFocusWith(null);
  assert.equal(result.released, true);
  assert.equal(result.verified, false);
  assert.equal(result.errorCode, "E_MODULE_ABSENT");
});

test("stale native release falls back to stopLessonLock + boolean OS verify", async () => {
  const calls: string[] = [];
  const native = fakeNative({
    stopLessonLock: async () => {
      calls.push("stop");
    },
    isLockTaskActive: () => false,
  });
  delete (native as Record<string, unknown>).releaseFocus;
  const ok = await releaseFocusWith(native);
  assert.deepEqual(calls, ["stop"]);
  assert.equal(ok.verified, true);
  assert.equal(ok.lockTaskModeState, "LOCK_TASK_MODE_NONE");

  // Still pinned after stop → honest unknown state + verify failure.
  const stuck = fakeNative({ isLockTaskActive: () => true });
  delete (stuck as Record<string, unknown>).releaseFocus;
  const bad = await releaseFocusWith(stuck);
  assert.equal(bad.verified, false);
  assert.equal(bad.lockTaskModeState, null);
  assert.equal(bad.errorCode, "E_RELEASE_VERIFY_FAILED");
});

/* ------------------------------------------------------------------ */
/* getLockState / verifyManagedProvisioning                            */
/* ------------------------------------------------------------------ */

test("getLockState: device-owner vs unmanaged capability mapping", () => {
  const owner = fakeNative({
    getLockState: () => ({
      isDeviceOwner: true,
      lockTaskModeState: "LOCK_TASK_MODE_LOCKED",
      capability: "managed_android_lock_task",
    }),
  });
  assert.deepEqual(getLockStateWith(owner), {
    isDeviceOwner: true,
    lockTaskModeState: "LOCK_TASK_MODE_LOCKED",
    capability: "managed_android_lock_task",
  });

  // Device owner but only PINNED → pinning, never the managed label.
  const pinnedOwner = fakeNative({
    getLockState: () => ({
      isDeviceOwner: true,
      lockTaskModeState: "LOCK_TASK_MODE_PINNED",
      capability: "managed_android_lock_task", // native over-claim
    }),
  });
  assert.equal(getLockStateWith(pinnedOwner).capability, "android_screen_pinning");

  const idleUnmanaged = fakeNative();
  assert.deepEqual(getLockStateWith(idleUnmanaged), {
    isDeviceOwner: false,
    lockTaskModeState: "LOCK_TASK_MODE_NONE",
    capability: "android_screen_pinning",
  });
});

test("getLockState: null native → honest unavailable; garbage state → in-app floor", () => {
  assert.deepEqual(getLockStateWith(null), {
    isDeviceOwner: false,
    lockTaskModeState: null,
    capability: "unavailable",
  });
  const garbled = fakeNative({
    getLockState: () => ({ isDeviceOwner: false, lockTaskModeState: 42, capability: "wat" }),
  });
  assert.deepEqual(getLockStateWith(garbled), {
    isDeviceOwner: false,
    lockTaskModeState: null,
    capability: "in_app_focus_only",
  });
});

test("verifyManagedProvisioning maps the admin component and permit flag; null-safe", () => {
  const native = fakeNative({
    verifyManagedProvisioning: () => ({
      isDeviceOwner: true,
      adminComponent: "com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver",
      lockTaskPermitted: true,
    }),
  });
  assert.deepEqual(verifyManagedProvisioningWith(native), {
    isDeviceOwner: true,
    adminComponent: "com.aivo.mobile/com.aivo.lessonlock.LessonLockAdminReceiver",
    lockTaskPermitted: true,
  });
  assert.deepEqual(verifyManagedProvisioningWith(null), {
    isDeviceOwner: false,
    adminComponent: null,
    lockTaskPermitted: false,
  });
});

/* ------------------------------------------------------------------ */
/* Events                                                              */
/* ------------------------------------------------------------------ */

test("lockStateChanged payloads are validated; capability recomputed from state", () => {
  const event = normalizeLockStateEvent({
    lockTaskModeState: "LOCK_TASK_MODE_PINNED",
    isDeviceOwner: true,
    capability: "managed_android_lock_task", // over-claim → recomputed
    timestampMs: 123,
  });
  assert.deepEqual(event, {
    lockTaskModeState: "LOCK_TASK_MODE_PINNED",
    isDeviceOwner: true,
    capability: "android_screen_pinning",
    timestampMs: 123,
  });
  assert.equal(normalizeLockStateEvent({ lockTaskModeState: "nope" }), null);
  assert.equal(normalizeLockStateEvent(null), null);
});

/* ------------------------------------------------------------------ */
/* Legacy API compatibility                                            */
/* ------------------------------------------------------------------ */

test("legacy startLessonLock: verified states map to the historical mode strings", async () => {
  const owner = fakeNative({
    isDeviceOwner: () => true,
    engageFocus: async () =>
      rawEngage({ isDeviceOwner: true, lockTaskModeState: "LOCK_TASK_MODE_LOCKED" }),
  });
  assert.equal(await startLessonLockWith(owner), "lock_task");
  assert.equal(inferRequestedMode(owner), "managed_android_lock_task");

  const pinned = fakeNative();
  assert.equal(await startLessonLockWith(pinned), "screen_pinning");
  assert.equal(inferRequestedMode(pinned), "android_screen_pinning");
});

test("legacy startLessonLock keeps the legacy-optimistic contract while pinning confirmation is pending", async () => {
  // Old behavior: resolve "screen_pinning" as soon as engagement was
  // attempted (Android's own confirm dialog governs). Verified truth stays
  // in engageFocus(); the legacy string reports the mechanism only.
  const pending = fakeNative({
    engageFocus: async () =>
      rawEngage({ lockTaskModeState: "LOCK_TASK_MODE_NONE", verified: false }),
  });
  assert.equal(await startLessonLockWith(pending), "screen_pinning");
});

test("legacy startLessonLock: hard failures and absent module → 'unavailable'", async () => {
  const broken = fakeNative({
    engageFocus: async () => {
      throw codedError("E_LESSON_LOCK_START", "boom");
    },
  });
  assert.equal(await startLessonLockWith(broken), "unavailable");
  assert.equal(await startLessonLockWith(null), "unavailable");
});

test("legacy startLessonLock passes through to the old native fn on stale binaries", async () => {
  const calls: string[] = [];
  const stale = fakeNative({
    startLessonLock: async () => {
      calls.push("legacy-start");
      return "lock_task";
    },
  });
  delete (stale as Record<string, unknown>).engageFocus;
  assert.equal(await startLessonLockWith(stale), "lock_task");
  assert.deepEqual(calls, ["legacy-start"]);
});

test("legacy stopLessonLock never throws into lesson UI, even on typed release failures", async () => {
  const native = fakeNative({
    releaseFocus: async () => {
      throw codedError("E_LESSON_LOCK_STOP", "boom");
    },
  });
  await stopLessonLockWith(native); // must not reject
  await stopLessonLockWith(null); // module absent → no-op
});

/* ------------------------------------------------------------------ */
/* Native session binding (audit F09)                                  */
/* ------------------------------------------------------------------ */

test("a session binding routes through engageFocusSession verbatim", async () => {
  const seen: unknown[] = [];
  const native = fakeNative({
    engageFocusSession: async (mode, options) => {
      seen.push([mode, options]);
      return rawEngage();
    },
    engageFocus: async () => {
      throw new Error("plain engageFocus must not be used when a binding is given");
    },
  });
  const result = await engageFocusWith(native, "android_screen_pinning", {
    operationId: "op-123",
    deadlineEpochMs: 1723000600000,
  });
  assert.equal(result.verified, true);
  assert.deepEqual(seen, [
    ["android_screen_pinning", { operationId: "op-123", deadlineEpochMs: 1723000600000 }],
  ]);
});

test("no binding → the plain engageFocus path; engageFocusSession untouched", async () => {
  const native = fakeNative({
    engageFocusSession: async () => {
      throw new Error("engageFocusSession must not be used without a binding");
    },
  });
  const result = await engageFocusWith(native, "android_screen_pinning");
  assert.equal(result.verified, true);
});

test("binding on a stale binary (no engageFocusSession) still engages via engageFocus", async () => {
  // The native deadline safety is simply absent on an old binary — the
  // engage itself must not be lost with it (JS-side duration enforcement
  // remains, exactly as before the native layer learned deadlines).
  const native = fakeNative();
  delete (native as Record<string, unknown>).engageFocusSession;
  const result = await engageFocusWith(native, "android_screen_pinning", {
    operationId: "op-123",
    deadlineEpochMs: 1723000600000,
  });
  assert.equal(result.verified, true);
  assert.equal(result.lockTaskModeState, "LOCK_TASK_MODE_PINNED");
});

test("securityPatch travels with the engage result; absent → null", async () => {
  const withPatch = await engageFocusWith(
    fakeNative({ engageFocus: async () => rawEngage({ securityPatch: "2026-08-05" }) }),
    "android_screen_pinning",
  );
  assert.equal(withPatch.securityPatch, "2026-08-05");
  const without = await engageFocusWith(fakeNative(), "android_screen_pinning");
  assert.equal(without.securityPatch, null);
});

/* ------------------------------------------------------------------ */
/* Capability snapshot + durable test evidence (audit F09)             */
/* ------------------------------------------------------------------ */

function rawSnapshot(overrides: Record<string, unknown> = {}): Record<string, unknown> {
  return {
    isDeviceOwner: true,
    lockTaskPermitted: true,
    lockTaskModeState: "LOCK_TASK_MODE_NONE",
    offeredCapability: "managed_android_lock_task",
    androidVersion: "14 (SDK 34)",
    securityPatch: "2026-08-05",
    appBuild: "1.0.0 (42)",
    aivoosVersion: "aivoos-1.4.0",
    deviceIdentity: { serial: "PAD-1", model: "AIVO Pad 11" },
    focusTestEvidence: { testedAtMs: 1723000000000, passed: true, capability: "aivoos_verified" },
    timestampMs: 1723000000002,
    ...overrides,
  };
}

test("capability snapshot: validated shape, evidence carried through", () => {
  const snap = getCapabilitySnapshotWith(
    fakeNative({ getCapabilitySnapshot: () => rawSnapshot() }),
  );
  assert.ok(snap);
  assert.equal(snap.isDeviceOwner, true);
  assert.equal(snap.securityPatch, "2026-08-05");
  assert.equal(snap.aivoosVersion, "aivoos-1.4.0");
  assert.deepEqual(snap.focusTestEvidence, {
    testedAtMs: 1723000000000,
    passed: true,
    capability: "aivoos_verified",
  });
});

test("snapshot offeredCapability is recomputed from state+owner, never trusted", () => {
  const snap = getCapabilitySnapshotWith(
    fakeNative({
      getCapabilitySnapshot: () =>
        rawSnapshot({
          isDeviceOwner: false,
          lockTaskModeState: "LOCK_TASK_MODE_NONE",
          // Garbled native claim: a non-owner idle device offering managed.
          offeredCapability: "managed_android_lock_task",
        }),
    }),
  );
  assert.equal(snap?.offeredCapability, "android_screen_pinning");
});

test("garbled test evidence never reads as a pass", () => {
  const noTimestamp = getCapabilitySnapshotWith(
    fakeNative({
      getCapabilitySnapshot: () =>
        rawSnapshot({ focusTestEvidence: { passed: true, capability: "aivoos_verified" } }),
    }),
  );
  assert.equal(noTimestamp?.focusTestEvidence, null);
  const passedString = getCapabilitySnapshotWith(
    fakeNative({
      getCapabilitySnapshot: () =>
        rawSnapshot({ focusTestEvidence: { testedAtMs: 1, passed: "true", capability: "x" } }),
    }),
  );
  assert.equal(passedString?.focusTestEvidence?.passed, false);
  assert.equal(passedString?.focusTestEvidence?.capability, null);
});

test("snapshot is null on absent module, stale binary, or a throwing native", () => {
  assert.equal(getCapabilitySnapshotWith(null), null);
  const stale = fakeNative();
  delete (stale as Record<string, unknown>).getCapabilitySnapshot;
  assert.equal(getCapabilitySnapshotWith(stale), null);
  assert.equal(
    getCapabilitySnapshotWith(
      fakeNative({
        getCapabilitySnapshot: () => {
          throw new Error("boom");
        },
      }),
    ),
    null,
  );
});

test("recordFocusTestResult forwards the observed verdict and returns stored evidence", () => {
  const seen: unknown[] = [];
  const evidence = recordFocusTestResultWith(
    fakeNative({
      recordFocusTestResult: (passed, capability) => {
        seen.push([passed, capability]);
        return { testedAtMs: 1723000000003, passed, capability };
      },
    }),
    false,
    "managed_android_lock_task",
  );
  assert.deepEqual(seen, [[false, "managed_android_lock_task"]]);
  // A FAILED test stays failed through every layer.
  assert.deepEqual(evidence, {
    testedAtMs: 1723000000003,
    passed: false,
    capability: "managed_android_lock_task",
  });
  // Unstorable evidence is null — treat as unrecorded, never as passed.
  assert.equal(recordFocusTestResultWith(null, true, "aivoos_verified"), null);
});

/* ------------------------------------------------------------------ */
/* Native session reconcile (audit F08)                                */
/* ------------------------------------------------------------------ */

test("reconcile passes the native outcome through validated", async () => {
  const outcome = await reconcileNativeSessionWith(
    fakeNative({
      reconcileNativeSession: async () => ({
        hadRecord: true,
        expired: true,
        policyRestored: true,
        lockReleased: true,
        operationId: "op-9",
        lockTaskModeState: "LOCK_TASK_MODE_NONE",
      }),
    }),
  );
  assert.deepEqual(outcome, {
    hadRecord: true,
    expired: true,
    policyRestored: true,
    lockReleased: true,
    operationId: "op-9",
    lockTaskModeState: "LOCK_TASK_MODE_NONE",
  });
});

test("reconcile: absent module / stale binary / garbled result → honest no-record", async () => {
  const empty = {
    hadRecord: false,
    expired: false,
    policyRestored: false,
    lockReleased: false,
    operationId: null,
    lockTaskModeState: null,
  };
  assert.deepEqual(await reconcileNativeSessionWith(null), empty);
  const stale = fakeNative();
  delete (stale as Record<string, unknown>).reconcileNativeSession;
  assert.deepEqual(await reconcileNativeSessionWith(stale), empty);
  assert.deepEqual(
    await reconcileNativeSessionWith(
      fakeNative({
        reconcileNativeSession: async () => ({ hadRecord: "yes", expired: 1 }) as never,
      }),
    ),
    empty,
  );
});
