/**
 * Platform capability contract — the verified protection modes a device can
 * offer, and what each mode may honestly claim (design board 1a, the single
 * truth table). These are DISTINCT verified capabilities; never collapse
 * them into one boolean, and never render "device locked" unless the
 * operating-system state has been verified for that capability.
 */

/** The distinct verified Focus capabilities. */
export type FocusCapability =
  | "aivoos_verified"
  | "managed_android_lock_task"
  | "android_screen_pinning"
  | "ios_family_controls"
  | "ios_family_controls_guided_access"
  | "ios_supervised_single_app"
  | "in_app_focus_only"
  | "unavailable";

export const FOCUS_CAPABILITIES: readonly FocusCapability[] = [
  "aivoos_verified",
  "managed_android_lock_task",
  "android_screen_pinning",
  "ios_family_controls",
  "ios_family_controls_guided_access",
  "ios_supervised_single_app",
  "in_app_focus_only",
  "unavailable",
];

export function isFocusCapability(value: string): value is FocusCapability {
  return (FOCUS_CAPABILITIES as readonly string[]).includes(value);
}

/**
 * Capabilities whose VERIFIED engagement may claim "Device locked to AIVO".
 * Everything else must use the honest reduced/partial-protection labels.
 * Screen pinning is exitable by the device's own gesture and iOS Family
 * Controls only shields chosen apps — neither is a device lock.
 */
export const DEVICE_LOCK_CAPABLE: readonly FocusCapability[] = [
  "aivoos_verified",
  "managed_android_lock_task",
  "ios_supervised_single_app",
];

export function capabilityMayClaimDeviceLock(capability: FocusCapability): boolean {
  return (DEVICE_LOCK_CAPABLE as readonly string[]).includes(capability);
}

/**
 * Design truth-matrix tier (board 1a): 1 strongest … 5 guard-only;
 * `null` = unavailable (no Focus protection possible on this device).
 */
export function capabilityTruthTier(capability: FocusCapability): 1 | 2 | 3 | 4 | 5 | null {
  switch (capability) {
    case "aivoos_verified":
      return 1;
    case "managed_android_lock_task":
    case "ios_supervised_single_app":
      return 2;
    case "android_screen_pinning":
      return 3;
    case "ios_family_controls":
    case "ios_family_controls_guided_access":
      return 4;
    case "in_app_focus_only":
      return 5;
    case "unavailable":
      return null;
  }
}

/**
 * i18n label KEYS for each capability (the 9 exhaustive status labels live
 * under `focus.capability.*` / `focus.capabilityStatus.*` in the message
 * catalogs). UI must translate these keys — never hardcode the English.
 */
export function capabilityLabelKey(capability: FocusCapability): string {
  return `focus.capability.${capability}`;
}

/**
 * Per-device capability lifecycle (design doc 06):
 * setup_incomplete → permission_required → testing → verified(capability)
 * → needs_attention(reason) → re-verify → verified | guard_only;
 * `unsupported` is terminal until the OS or app changes.
 */
export type FocusCapabilityStatus =
  | "setup_incomplete"
  | "permission_required"
  | "testing"
  | "verified"
  | "needs_attention"
  | "unsupported";

export const FOCUS_CAPABILITY_STATUSES: readonly FocusCapabilityStatus[] = [
  "setup_incomplete",
  "permission_required",
  "testing",
  "verified",
  "needs_attention",
  "unsupported",
];

export function isFocusCapabilityStatus(value: string): value is FocusCapabilityStatus {
  return (FOCUS_CAPABILITY_STATUSES as readonly string[]).includes(value);
}

/** Why a previously verified capability now needs attention. */
export type CapabilityAttentionReason = "drift" | "permission_lost" | "version";

/**
 * Android lock-task mode as reported by `ActivityManager.getLockTaskModeState()`.
 * PINNED (user-exitable screen pinning) must NEVER be presented as LOCKED
 * (managed full lock task).
 */
export type AndroidLockTaskModeState =
  | "LOCK_TASK_MODE_NONE"
  | "LOCK_TASK_MODE_PINNED"
  | "LOCK_TASK_MODE_LOCKED";

/** iOS Family Controls authorization outcome (design doc 06). */
export type IosFocusAuthorizationStatus =
  | "notDetermined"
  | "approved_child"
  | "approved_individual"
  | "denied"
  | "restricted";

/** Guided Access observation (informational; detected, never claimed). */
export type GuidedAccessState = "not_configured" | "configured" | "active" | "ended";

/** Device management mode persisted per device (never inferred per-request). */
export type DeviceManagementMode =
  | "aivo_pad"
  | "android_device_owner"
  | "android_unmanaged"
  | "ios_supervised"
  | "ios_unsupervised";

export const DEVICE_MANAGEMENT_MODES: readonly DeviceManagementMode[] = [
  "aivo_pad",
  "android_device_owner",
  "android_unmanaged",
  "ios_supervised",
  "ios_unsupervised",
];

/**
 * How a device row came to exist — the auditable provenance behind every
 * managed-authority and hardware-inclusion decision (audit F07). ONLY
 * `admin_enrollment` (the server-controlled provisioning chain: an
 * admin-minted enrollment code redeemed at POST /api/devices/enroll) can
 * back Aivo Pad / device-owner authority; `byod_pairing` rows carry
 * whatever unmanaged mode the server derived at pairing; `unknown` marks
 * rows that predate provenance (seeded/dev) and never grants authority.
 */
export type DeviceEnrollmentProvenance = "admin_enrollment" | "byod_pairing" | "unknown";

export const DEVICE_ENROLLMENT_PROVENANCES: readonly DeviceEnrollmentProvenance[] = [
  "admin_enrollment",
  "byod_pairing",
  "unknown",
];

/** Device platform vocabulary shared by fleet, pairing and session records. */
export type FocusDevicePlatform = "aivoos" | "android" | "ios";

/** Device class for display and policy scoping. */
export type FocusDeviceClass = "aivo_pad" | "phone" | "tablet";
