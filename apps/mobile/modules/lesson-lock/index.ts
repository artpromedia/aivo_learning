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
  getLockStateWith,
  inferRequestedMode,
  normalizeLockStateEvent,
  releaseFocusWith,
  startLessonLockWith,
  stopLessonLockWith,
  verifyManagedProvisioningWith,
  type DeviceIdentity,
  type FocusCapability,
  type FocusEngageResult,
  type FocusReleaseResult,
  type LessonLockMode,
  type LessonLockNativeModule,
  type LockState,
  type LockStateChangedEvent,
  type ManagedProvisioningState,
  type ProvisioningExtras,
} from "./core";

export { LessonLockReleaseError } from "./core";
export type {
  AndroidLockTaskModeState,
  DeviceIdentity,
  FocusCapability,
  FocusEngageResult,
  FocusErrorCode,
  FocusReleaseResult,
  LessonLockMode,
  LockState,
  LockStateChangedEvent,
  ManagedProvisioningState,
  ProvisioningExtras,
} from "./core";

const native = requireOptionalNativeModule<LessonLockNativeModule>("LessonLock");

/* ------------------------------------------------------------------ */
/* Structured API (AIVO Focus)                                         */
/* ------------------------------------------------------------------ */

/**
 * Engage native focus protection and VERIFY it against the OS. Never
 * throws; failures come back as honest structured results. When
 * `requestedMode` is omitted the device's own tier is requested
 * (managed lock task for device owners, screen pinning otherwise).
 */
export async function engageFocus(requestedMode?: FocusCapability): Promise<FocusEngageResult> {
  return engageFocusWith(native, requestedMode ?? inferRequestedMode(native));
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
