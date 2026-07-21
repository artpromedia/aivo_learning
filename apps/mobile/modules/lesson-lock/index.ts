/**
 * Lesson Lock native surface — thin, null-safe wrapper over the Android
 * module.
 *
 * PLATFORM DIFFERENCE (deliberate, documented):
 *  - Android (the AIVO Pad path — AivoOS is Android-based): real enforcement
 *    via Lock Task Mode; full lock-task when the app is device owner /
 *    dedicated device, screen pinning otherwise.
 *  - iOS: there is NO programmatic app-locking API. Managed iPads are locked
 *    via MDM Single App Mode pushed from the backend (services/devices/mdm.ts
 *    deployKioskProfile); this wrapper resolves "unavailable" and the app
 *    shows the in-app session gate UI only. Never claim device-level locking
 *    on iOS in UI copy.
 *  - Web preview / Expo Go: module absent → "unavailable" no-ops.
 */
import { requireOptionalNativeModule } from "expo-modules-core";

export type LessonLockMode = "lock_task" | "screen_pinning" | "unavailable";

export interface ProvisioningExtras {
  enrollmentCode: string;
  apiBase: string;
}

export interface DeviceIdentity {
  serial: string;
  model: string;
}

interface LessonLockNativeModule {
  isDeviceOwner(): boolean;
  isLockTaskActive(): boolean;
  startLessonLock(): Promise<LessonLockMode>;
  stopLessonLock(): Promise<void>;
  getProvisioningExtras(): ProvisioningExtras | null;
  clearProvisioningExtras(): void;
  getDeviceIdentity(): DeviceIdentity;
}

const native = requireOptionalNativeModule<LessonLockNativeModule>("LessonLock");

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

/** Engage the lesson lock; resolves the mode that actually engaged. */
export async function startLessonLock(): Promise<LessonLockMode> {
  if (!native) return "unavailable";
  try {
    return await native.startLessonLock();
  } catch {
    return "unavailable";
  }
}

/** Release the lesson lock. Safe to call when not locked. */
export async function stopLessonLock(): Promise<void> {
  if (!native) return;
  try {
    await native.stopLessonLock();
  } catch {
    /* releasing must never throw into lesson UI */
  }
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
