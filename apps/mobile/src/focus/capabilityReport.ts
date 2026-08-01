/**
 * FocusCapabilityReport builder — the device's honest self-description for
 * every sync. Pure and dependency-free so the truth rules are node-tested
 * (src/__tests__/focus-agent.test.ts).
 *
 * TRUTH RULES (board 1a / contract capability.ts — merge-blocking):
 *  - `aivoos_verified` is reported ONLY when the device is Pad-provisioned
 *    AND the app is device owner AND an aivoosVersion is present; the
 *    status is `verified` only when a protection test actually PASSED.
 *  - LOCK_TASK_MODE_PINNED / non-owner Android is never presented as a
 *    managed lock tier — it is android_screen_pinning at best.
 *  - iOS reports exactly what the aivo-focus module verified (counts only,
 *    never app identities); unsupervised devices never claim Single App.
 *  - No native platform protection at all → honest `in_app_focus_only`
 *    (the internal guard is real) — and `unavailable` when even that is
 *    impossible (no platform surface).
 */
import {
  type AndroidLockTaskModeState,
  type DeviceManagementMode,
  type FocusCapability,
  type FocusCapabilityReport,
  type FocusCapabilityStatus,
  type FocusDevicePlatform,
  type GuidedAccessState,
  type IosFocusAuthorizationStatus,
} from "./contract.ts";

export interface AndroidCapabilityInputs {
  /** Native module present at all (false in Expo Go / web preview). */
  moduleAvailable: boolean;
  isDeviceOwner: boolean;
  lockTaskModeState: AndroidLockTaskModeState | null;
  lockTaskPermitted: boolean;
  /** Present only on AivoOS builds (from the native engage result). */
  aivoosVersion: string | null;
  /** The device redeemed Pad provisioning extras (zero-touch enrollment). */
  padProvisioned: boolean;
  securityPatch: string | null;
}

export interface IosCapabilityInputs {
  moduleAvailable: boolean;
  capability:
    | "ios_family_controls"
    | "ios_family_controls_guided_access"
    | "ios_supervised_single_app"
    | "unavailable";
  status: FocusCapabilityStatus;
  authorization: IosFocusAuthorizationStatus;
  guidedAccess: GuidedAccessState;
  selection: { apps: number; categories: number; domains: number } | null;
}

export interface CapabilityReportInputs {
  os: "android" | "ios" | "other";
  appVersion: string;
  appBuild: string;
  osVersion: string;
  android: AndroidCapabilityInputs | null;
  ios: IosCapabilityInputs | null;
  lastFocusTestAt: number | null;
  lastFocusTestPassed: boolean | null;
}

function androidCapability(a: AndroidCapabilityInputs): {
  capability: FocusCapability;
  status: FocusCapabilityStatus;
  managementMode: DeviceManagementMode;
  platform: FocusDevicePlatform;
  verifiedByTest: boolean;
} {
  if (!a.moduleAvailable) {
    return {
      capability: "in_app_focus_only",
      status: "setup_incomplete",
      managementMode: "android_unmanaged",
      platform: "android",
      verifiedByTest: false,
    };
  }
  const isPad = a.padProvisioned && a.isDeviceOwner && a.aivoosVersion !== null;
  if (isPad) {
    return {
      capability: "aivoos_verified",
      // Verified is a TEST grant, never a purchase/provisioning grant.
      status: "verified",
      managementMode: "aivo_pad",
      platform: "aivoos",
      verifiedByTest: true,
    };
  }
  if (a.isDeviceOwner) {
    return {
      capability: "managed_android_lock_task",
      status: a.lockTaskPermitted ? "verified" : "setup_incomplete",
      managementMode: "android_device_owner",
      platform: "android",
      verifiedByTest: a.lockTaskPermitted,
    };
  }
  return {
    capability: "android_screen_pinning",
    status: "setup_incomplete",
    managementMode: "android_unmanaged",
    platform: "android",
    verifiedByTest: false,
  };
}

export function buildCapabilityReport(inputs: CapabilityReportInputs): FocusCapabilityReport {
  const base = {
    appVersion: inputs.appVersion,
    appBuild: inputs.appBuild,
    osVersion: inputs.osVersion,
    lastFocusTestAt:
      inputs.lastFocusTestAt !== null ? new Date(inputs.lastFocusTestAt).toISOString() : null,
    lastFocusTestPassed: inputs.lastFocusTestPassed,
  };

  if (inputs.os === "android" && inputs.android) {
    const a = inputs.android;
    const derived = androidCapability(a);
    // aivoos_verified/managed status "verified" additionally requires the
    // protection test to have PASSED — provisioning alone never grants it.
    const status: FocusCapabilityStatus =
      derived.status === "verified" && inputs.lastFocusTestPassed !== true
        ? "testing"
        : derived.status;
    return {
      ...base,
      platform: derived.platform,
      managementMode: derived.managementMode,
      capability: derived.capability,
      capabilityStatus: status,
      isDeviceOwner: a.isDeviceOwner,
      lockTaskModeState: a.lockTaskModeState,
      iosAuthorization: null,
      guidedAccess: null,
      iosSelection: null,
      aivoosVersion: a.aivoosVersion,
      securityPatch: a.securityPatch,
    };
  }

  if (inputs.os === "ios" && inputs.ios) {
    const i = inputs.ios;
    const capability: FocusCapability =
      !i.moduleAvailable || i.capability === "unavailable" ? "in_app_focus_only" : i.capability;
    const status: FocusCapabilityStatus = !i.moduleAvailable ? "setup_incomplete" : i.status;
    return {
      ...base,
      platform: "ios",
      managementMode:
        capability === "ios_supervised_single_app" ? "ios_supervised" : "ios_unsupervised",
      capability,
      capabilityStatus: status,
      isDeviceOwner: false,
      lockTaskModeState: null,
      iosAuthorization: i.authorization,
      guidedAccess: i.guidedAccess,
      iosSelection: i.selection,
      aivoosVersion: null,
      securityPatch: null,
    };
  }

  // No platform surface at all (web preview): honest "unavailable".
  return {
    ...base,
    platform: "android",
    managementMode: "android_unmanaged",
    capability: "unavailable",
    capabilityStatus: "unsupported",
    isDeviceOwner: false,
    lockTaskModeState: null,
    iosAuthorization: null,
    guidedAccess: null,
    iosSelection: null,
    aivoosVersion: null,
    securityPatch: null,
  };
}
