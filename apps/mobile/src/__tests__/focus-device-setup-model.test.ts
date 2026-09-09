/**
 * FocusDeviceSetup pure model (audit F02/F03/F09): pairing failure mapping,
 * the Android lock-test verdict (ownership is never a pass; engage AND
 * release must both be OS-verified), iOS failure keys, and step advancement.
 */
import { test } from "node:test";
import assert from "node:assert/strict";
import {
  afterPairAttempt,
  androidTestVerdict,
  INITIAL_SETUP_STEP,
  iosTestFailureKey,
  normalizePairingCode,
  pairFailureView,
} from "../focus/deviceSetupModel.ts";

test("pairing code normalization: separators stripped, uppercased", () => {
  assert.equal(normalizePairingCode("  ab-12 cd\n"), "AB12CD");
  assert.equal(normalizePairingCode("A1B2C3"), "A1B2C3");
});

test("pair failures map to distinct learner-safe states with correct retry semantics", () => {
  assert.deepEqual(pairFailureView("invalid"), { key: "invalidCode", sameCodeRetry: false });
  assert.deepEqual(pairFailureView("denied"), { key: "denied", sameCodeRetry: false });
  // Offline: nothing reached the server, so the SAME code may be retried.
  assert.deepEqual(pairFailureView("network"), { key: "offline", sameCodeRetry: true });
});

test("a successful pair advances to the learner confirmation step", () => {
  assert.deepEqual(afterPairAttempt({ outcome: "paired", learnerFirstName: "Liam" }), {
    step: "waiting_confirm",
    learnerFirstName: "Liam",
  });
  assert.deepEqual(afterPairAttempt({ outcome: "invalid", learnerFirstName: null }), {
    step: "enter_code",
    error: { key: "invalidCode", sameCodeRetry: false },
  });
  assert.equal(INITIAL_SETUP_STEP.step, "enter_code");
});

/* --------------------------- Android verdict --------------------------- */

test("full pass requires OS-verified engage AND OS-verified release", () => {
  const verdict = androidTestVerdict({
    requestedManaged: false,
    engageVerified: true,
    engagedState: "LOCK_TASK_MODE_PINNED",
    releaseReleased: true,
    releaseVerified: true,
  });
  assert.deepEqual(verdict, {
    passed: true,
    testedCapability: "android_screen_pinning",
    failure: null,
  });
  const managed = androidTestVerdict({
    requestedManaged: true,
    engageVerified: true,
    engagedState: "LOCK_TASK_MODE_LOCKED",
    releaseReleased: true,
    releaseVerified: true,
  });
  assert.equal(managed.passed, true);
  assert.equal(managed.testedCapability, "managed_android_lock_task");
});

test("a declined/pending pinning confirmation is 'cancelled', never an error or a pass", () => {
  const verdict = androidTestVerdict({
    requestedManaged: false,
    engageVerified: false,
    engagedState: "LOCK_TASK_MODE_NONE",
    releaseReleased: false,
    releaseVerified: false,
  });
  assert.equal(verdict.passed, false);
  assert.equal(verdict.failure, "cancelled_or_pending");
});

test("a managed request that never reached LOCKED is engage_failed (ownership alone is not a test)", () => {
  const verdict = androidTestVerdict({
    requestedManaged: true,
    engageVerified: false,
    engagedState: "LOCK_TASK_MODE_NONE",
    releaseReleased: false,
    releaseVerified: false,
  });
  assert.equal(verdict.passed, false);
  assert.equal(verdict.failure, "engage_failed");
});

test("engaged but not verifiably released → release_failed, never a pass", () => {
  const verdict = androidTestVerdict({
    requestedManaged: false,
    engageVerified: true,
    engagedState: "LOCK_TASK_MODE_PINNED",
    releaseReleased: true,
    releaseVerified: false,
  });
  assert.equal(verdict.passed, false);
  assert.equal(verdict.failure, "release_failed");
  assert.equal(verdict.testedCapability, "android_screen_pinning");
});

/* ----------------------------- iOS mapping ----------------------------- */

test("iOS shield-test failure categories map to learner-safe keys", () => {
  assert.equal(iosTestFailureKey("shield_readback_failed"), "readback");
  assert.equal(iosTestFailureKey("monitor_schedule_failed"), "schedule");
  assert.equal(iosTestFailureKey("extension_marker_timeout"), "extension");
  assert.equal(iosTestFailureKey("clear_verify_failed"), "clear");
  assert.equal(iosTestFailureKey(null), "unknown");
  assert.equal(iosTestFailureKey("anything_else"), "unknown");
});
