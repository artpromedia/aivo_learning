/**
 * Lesson Lock native surface — thin, null-safe wrapper over the Android
 * module. All result/error mapping lives in ./core.ts (pure, node-tested in
 * src/__tests__/lesson-lock-structured.test.ts); this file only binds the
 * real native module.
 *
 * PLATFORM DIFFERENCE (deliberate, documented):
 *  - Android (the AIVO Pad path — AivoOS is Android-based): real enforcement
 *    via Lock Task Mode; full lock-task when the app is device owner /
 *    dedicated device, screen pinning otherwise. PINNED is never presented
 *    as LOCKED.
 *  - iOS: there is NO programmatic app-locking API. Managed iPads use MDM
 *    Single App Mode pushed from the backend (services/devices/mdm.ts
 *    deployKioskProfile); this wrapper resolves honest "unavailable"
 *    results and the app shows the in-app session gate UI only. Never claim
 *    device-level locking on iOS in UI copy.
 *  - Web preview / Expo Go: module absent → honest "unavailable" no-ops.
 *
 * Two API generations, both supported:
 *  - LEGACY (existing call sites — LessonLockProvider/lessonLockController):
 *    startLessonLock/stopLessonLock/isDeviceOwner/isLockTaskActive/
 *    getProvisioningExtras/clearProvisioningExtras/getDeviceIdentity.
 *    Contracts unchanged; they now delegate through the structured path.
 *  - STRUCTURED (AIVO Focus): engageFocus/releaseFocus/getLockState/
 *    verifyManagedProvisioning/addLockStateListener with OS-verified,
 *    contract-aligned results (see @aivo/focus-contract).
 */
import { requireOptionalNativeModule } from "expo-modules-core";

import {
  engageFocusWith,
  getCapabilitySnapshotWith,
  getLockStateWith,
  inferRequestedMode,
  normalizeLockStateEvent,
  recordFocusTestResultWith,
  reconcileNativeSessionWith,
  releaseFocusWith,
  startLessonLockWith,
  stopLessonLockWith,
  verifyManagedProvisioningWith,
  type DeviceIdentity,
  type FocusCapability,
  type FocusEngageResult,
  type FocusEngageSessionBinding,
  type FocusReleaseResult,
  type FocusTestEvidence,
  type LessonLockMode,
  type LessonLockNativeModule,
  type LockState,
  type LockStateChangedEvent,
  type ManagedProvisioningState,
  type NativeCapabilitySnapshot,
  type NativeReconcileOutcome,
  type ProvisioningExtras,
} from "./core";

export { LessonLockReleaseError } from "./core";
export type {
  AndroidLockTaskModeState,
  DeviceIdentity,
  FocusCapability,
  FocusEngageResult,
  FocusEngageSessionBinding,
  FocusErrorCode,
  FocusReleaseResult,
  FocusTestEvidence,
  LessonLockMode,
  LockState,
  LockStateChangedEvent,
  ManagedProvisioningState,
  NativeCapabilitySnapshot,
  NativeReconcileOutcome,
  ProvisioningExtras,
} from "./core";

const native = requireOptionalNativeModule<LessonLockNativeModule>("LessonLock");

/**
 * Whether this binary links the Lesson Lock module. False on iOS, web, Expo Go
 * and, by decision D8, every Android build without AIVO_LESSON_LOCK_ANDROID=1
 * (the Play Store build). Every call below already degrades to "unavailable";
 * providers use this to skip device work that only a Pad build can finish.
 */
export function isLessonLockNativeAvailable(): boolean {
  return native !== null;
}

/* ------------------------------------------------------------------ */
/* Structured API (AIVO Focus)                                         */
/* ------------------------------------------------------------------ */

/**
 * Engage native focus protection and VERIFY it against the OS. Never
 * throws; failures come back as honest structured results. When
 * `requestedMode` is omitted the device's own tier is requested
 * (managed lock task for device owners, screen pinning otherwise).
 *
 * Pass the owning session's binding so the NATIVE layer holds the
 * operationId + absolute deadline (audit F09): expiry cleanup then
 * survives a hung or dead JS thread. Omitting it (or running against a
 * stale native binary) leaves duration enforcement JS-side only.
 */
export async function engageFocus(
  requestedMode?: FocusCapability,
  session?: FocusEngageSessionBinding,
): Promise<FocusEngageResult> {
  return engageFocusWith(native, requestedMode ?? inferRequestedMode(native), session);
}

/**
 * Durable capability snapshot — a plain read, callable before any engage
 * and after every cold start (audit F09). Null when the module is absent
 * or predates the snapshot; callers then report test evidence as unknown.
 */
export function getCapabilitySnapshot(): NativeCapabilitySnapshot | null {
  return getCapabilitySnapshotWith(native);
}

/**
 * Persist the outcome of a REAL protection self-test, exactly as observed.
 * The native store invalidates it when the app build, security patch, or
 * device-owner status change. Null = could not be stored (treat the test
 * as unrecorded — never as passed).
 */
export function recordFocusTestResult(
  passed: boolean,
  capability: FocusCapability,
): FocusTestEvidence | null {
  return recordFocusTestResultWith(native, passed, capability);
}

/**
 * Settle the persisted native session against reality (expired deadline →
 * release + session policy restore). The JS recovery path calls this even
 * with empty JS storage (audit F08) so orphaned native protection is
 * probed and cleaned from persisted native truth alone.
 */
export async function reconcileNativeSession(): Promise<NativeReconcileOutcome> {
  return reconcileNativeSessionWith(native);
}

/**
 * Release native focus protection and VERIFY the OS reports it gone.
 * Rejects with LessonLockReleaseError (typed code) on native failure —
 * callers can always re-query the truth via getLockState().
 */
export async function releaseFocus(): Promise<FocusReleaseResult> {
  return releaseFocusWith(native);
}

/** Current lock state straight from the OS; honest fallback when absent. */
export function getLockState(): LockState {
  return getLockStateWith(native);
}

/** Managed (Android Enterprise QR) provisioning verification. */
export function verifyManagedProvisioning(): ManagedProvisioningState {
  return verifyManagedProvisioningWith(native);
}

/**
 * Subscribe to native lock-state transitions ('lockStateChanged'). Emitted
 * on activity resume when the state moved (poll-on-resume — Android has no
 * public broadcast for pinning exits), immediately via the device-owner
 * admin callbacks on managed devices, and after every engage/release.
 * No-op subscription when the module is absent.
 */
export function addLockStateListener(
  listener: (event: LockStateChangedEvent) => void,
): { remove(): void } {
  if (!native || typeof native.addListener !== "function") {
    return { remove() {} };
  }
  try {
    return native.addListener("lockStateChanged", (raw) => {
      const event = normalizeLockStateEvent(raw);
      if (event) listener(event);
    });
  } catch {
    return { remove() {} };
  }
}

/* ------------------------------------------------------------------ */
/* Legacy API (existing call sites — contracts unchanged)              */
/* ------------------------------------------------------------------ */

/** True when the AIVO app is the provisioned device owner (AivoOS / MDM). */
export function isDeviceOwner(): boolean {
  try {
    return native?.isDeviceOwner() ?? false;
  } catch {
    return false;
  }
}

/** True while lock task / screen pinning is engaged right now. */
export function isLockTaskActive(): boolean {
  try {
    return native?.isLockTaskActive() ?? false;
  } catch {
    return false;
  }
}

/** Engage the lesson lock; resolves the mode that engagement used. */
export async function startLessonLock(): Promise<LessonLockMode> {
  return startLessonLockWith(native);
}

/** Release the lesson lock. Safe to call when not locked; never throws. */
export async function stopLessonLock(): Promise<void> {
  return stopLessonLockWith(native);
}

/** Admin extras captured during device-owner (QR) provisioning, or null. */
export function getProvisioningExtras(): ProvisioningExtras | null {
  try {
    const extras = native?.getProvisioningExtras() ?? null;
    return extras?.enrollmentCode ? extras : null;
  } catch {
    return null;
  }
}

/** Drop the captured provisioning extras (after redemption settles). */
export function clearProvisioningExtras(): void {
  try {
    native?.clearProvisioningExtras();
  } catch {
    /* nothing to clear */
  }
}

/** Hardware serial (device owner) / ANDROID_ID fallback + model; null when
 *  no native module is present (iOS / web preview / Expo Go). */
export function getDeviceIdentity(): DeviceIdentity | null {
  try {
    return native?.getDeviceIdentity() ?? null;
  } catch {
    return null;
  }
}
