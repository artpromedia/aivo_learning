/**
 * AIVO Focus contract — MOBILE MIRROR of @aivo/focus-contract.
 *
 * apps/mobile sits outside the pnpm workspace and cannot import
 * @aivo/focus-contract at runtime (no Metro alias — babel.config.js is
 * toolchain-owned and frozen), so this file carries literal copies of the
 * contract values the device engine needs, following the accepted RN
 * pattern (src/lib/storeIdentity.ts, modules/aivo-focus/src/surface.ts,
 * modules/lesson-lock/core.ts).
 *
 * DRIFT-LOCKED: src/__tests__/focus-contract.test.ts deep-equals every
 * runtime value below against the canonical package build
 * (packages/focus-contract/dist) and fails the suite the moment anything
 * diverges. Change the canonical package FIRST, then this mirror.
 *
 * NO imports — this file runs under plain `node --experimental-strip-types`
 * (the house convention for contract-tested mobile logic).
 */

/* ------------------------------------------------------------------ */
/* session.ts mirror                                                    */
/* ------------------------------------------------------------------ */

export type FocusSessionState =
  | "idle"
  | "entitlement_check"
  | "readiness_check"
  | "authorization_required"
  | "engaging_internal_guard"
  | "engaging_platform_protection"
  | "awaiting_platform_confirmation"
  | "platform_verified"
  | "registering_server"
  | "active"
  | "degraded"
  | "break"
  | "release_requested"
  | "release_delivered"
  | "releasing_platform"
  | "release_verification_failed"
  | "released"
  | "expired"
  | "recovery_required"
  | "quarantined";

export const FOCUS_SESSION_STATES: readonly FocusSessionState[] = [
  "idle",
  "entitlement_check",
  "readiness_check",
  "authorization_required",
  "engaging_internal_guard",
  "engaging_platform_protection",
  "awaiting_platform_confirmation",
  "platform_verified",
  "registering_server",
  "active",
  "degraded",
  "break",
  "release_requested",
  "release_delivered",
  "releasing_platform",
  "release_verification_failed",
  "released",
  "expired",
  "recovery_required",
  "quarantined",
];

export function isFocusSessionState(value: string): value is FocusSessionState {
  return (FOCUS_SESSION_STATES as readonly string[]).includes(value);
}

/** Allowed transitions (contract session.ts — the ONE machine). */
export const FOCUS_SESSION_TRANSITIONS: Readonly<
  Record<FocusSessionState, readonly FocusSessionState[]>
> = {
  idle: ["entitlement_check"],
  entitlement_check: ["readiness_check", "idle"],
  readiness_check: ["authorization_required", "engaging_internal_guard", "idle"],
  authorization_required: ["readiness_check", "idle"],
  engaging_internal_guard: ["engaging_platform_protection", "registering_server", "idle"],
  engaging_platform_protection: [
    "awaiting_platform_confirmation",
    "platform_verified",
    "degraded",
    "recovery_required",
    "idle",
  ],
  awaiting_platform_confirmation: ["platform_verified", "degraded", "recovery_required", "idle"],
  platform_verified: ["registering_server"],
  registering_server: ["active", "recovery_required"],
  active: [
    "degraded",
    "break",
    "release_requested",
    "releasing_platform",
    "expired",
    "recovery_required",
    "quarantined",
  ],
  degraded: [
    "active",
    "break",
    "release_requested",
    "releasing_platform",
    "expired",
    "recovery_required",
    "quarantined",
  ],
  break: ["active", "degraded", "release_requested", "releasing_platform", "expired"],
  release_requested: ["release_delivered", "releasing_platform", "active", "degraded", "expired"],
  release_delivered: ["releasing_platform", "expired"],
  releasing_platform: ["released", "release_verification_failed"],
  release_verification_failed: ["releasing_platform", "recovery_required", "quarantined"],
  released: ["idle"],
  expired: ["releasing_platform", "released", "recovery_required", "idle"],
  recovery_required: ["releasing_platform", "released", "quarantined", "idle"],
  quarantined: ["recovery_required", "idle"],
};

export function isFocusSessionTransitionAllowed(
  from: FocusSessionState,
  to: FocusSessionState,
): boolean {
  return (FOCUS_SESSION_TRANSITIONS[from] as readonly string[]).includes(to);
}

/** States in which the learner is inside a protected session. */
export const FOCUS_SESSION_PROTECTED_STATES: readonly FocusSessionState[] = [
  "active",
  "degraded",
  "break",
  "release_requested",
  "release_delivered",
];

/** Terminal states — the machine may only leave them toward `idle`. */
export const FOCUS_SESSION_TERMINAL_STATES: readonly FocusSessionState[] = [
  "released",
  "expired",
];

export type ProtectedSessionType =
  | "tutor_lesson"
  | "tutor_homework"
  | "homework"
  | "quiz"
  | "baseline_assessment"
  | "assessment";

export const PROTECTED_SESSION_TYPES: readonly ProtectedSessionType[] = [
  "tutor_lesson",
  "tutor_homework",
  "homework",
  "quiz",
  "baseline_assessment",
  "assessment",
];

export function isProtectedSessionType(value: string): value is ProtectedSessionType {
  return (PROTECTED_SESSION_TYPES as readonly string[]).includes(value);
}

export type FocusReleaseReason =
  | "completed"
  | "session_end"
  | "adult_release_local"
  | "adult_release_remote"
  | "offline_recovery_release"
  | "max_duration"
  | "offline_deadline"
  | "entitlement_ended"
  | "policy_disabled"
  | "device_removed"
  | "recovery";

export const FOCUS_RELEASE_REASONS: readonly FocusReleaseReason[] = [
  "completed",
  "session_end",
  "adult_release_local",
  "adult_release_remote",
  "offline_recovery_release",
  "max_duration",
  "offline_deadline",
  "entitlement_ended",
  "policy_disabled",
  "device_removed",
  "recovery",
];

/** The durable client-side session record (contract session.ts). */
export interface PersistedFocusSession {
  clientOperationId: string;
  tenantId: string;
  learnerId: string;
  deviceId: string;
  sessionType: ProtectedSessionType;
  sessionRef: string;
  entitlementSource: FocusEntitlementSource;
  requestedCapability: FocusCapability;
  verifiedCapability: FocusCapability | null;
  policyVersion: number;
  policyChecksum: string;
  startedAt: number;
  localDeadline: number;
  serverSessionId: string | null;
  state: FocusSessionState;
  releaseReason: FocusReleaseReason | null;
  retry: { attempts: number; nextAttemptAt: number | null };
  lastReconciledAt: number | null;
  authorizationSnapshot: Record<string, string | boolean | number | null>;
}

/* ------------------------------------------------------------------ */
/* capability.ts mirror                                                 */
/* ------------------------------------------------------------------ */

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

/** Capabilities whose VERIFIED engagement may claim "Device locked to AIVO". */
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
 * `null` = unavailable. Mirrors capabilityTruthTier in
 * packages/focus-contract/src/capability.ts (drift-locked).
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

export type AndroidLockTaskModeState =
  | "LOCK_TASK_MODE_NONE"
  | "LOCK_TASK_MODE_PINNED"
  | "LOCK_TASK_MODE_LOCKED";

export type IosFocusAuthorizationStatus =
  | "notDetermined"
  | "approved_child"
  | "approved_individual"
  | "denied"
  | "restricted";

export type GuidedAccessState = "not_configured" | "configured" | "active" | "ended";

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

export type FocusDevicePlatform = "aivoos" | "android" | "ios";

/* ------------------------------------------------------------------ */
/* entitlement.ts mirror                                                */
/* ------------------------------------------------------------------ */

/** AddOnEntitlementOrigin (billing-entitlements) | "none". */
export type FocusEntitlementSource =
  | "stripe"
  | "apple"
  | "google"
  | "device_included"
  | "contract"
  | "none";

export type AddOnSubscriptionStatus =
  | "pending"
  | "active"
  | "grace"
  | "billing_retry"
  | "on_hold"
  | "paused"
  | "canceled"
  | "expired"
  | "revoked"
  | "refunded";

/** Statuses that keep the entitlement GRANTED (grace never punishes). */
export const ADDON_GRANTING_STATUSES: readonly AddOnSubscriptionStatus[] = [
  "active",
  "grace",
  "billing_retry",
];

export type FocusEntitlementDecision =
  | "device_included"
  | "enterprise_contract"
  | "consumer_active"
  | "consumer_grace"
  | "denied";

export interface FocusEntitlementResolution {
  granted: boolean;
  decision: FocusEntitlementDecision;
  source: FocusEntitlementSource;
  status: AddOnSubscriptionStatus | null;
  validUntil: number | null;
  reconciliationDelayed: boolean;
}

/** A denied resolution (the fail-closed default). */
export const FOCUS_ENTITLEMENT_DENIED: FocusEntitlementResolution = {
  granted: false,
  decision: "denied",
  source: "none",
  status: null,
  validUntil: null,
  reconciliationDelayed: false,
};

/* ------------------------------------------------------------------ */
/* policy.ts mirror                                                     */
/* ------------------------------------------------------------------ */

export type ReducedProtectionPermission = "never" | "ask" | "allow";
export type GuidedAccessRequirement = "off" | "recommended" | "required";
export type FocusNotificationBehavior = "silence_all" | "allow_priority" | "unchanged";

export interface FocusScheduleWindow {
  days: number[];
  start: string;
  end: string;
}

export type FocusAccessibilityAllowance =
  | "system_accessibility_settings"
  | "external_switch_hardware"
  | "voice_control"
  | "screen_reader_navigation";

export type FocusReleaseRole =
  | "parent"
  | "caregiver"
  | "teacher"
  | "district_admin"
  | "platform_support";

export interface FocusPolicyConfig {
  enabled: boolean;
  protectedSessionTypes: ProtectedSessionType[];
  internalGuardRequired: boolean;
  requiredCapability: FocusCapability;
  reducedProtectionAllowed: ReducedProtectionPermission;
  screenPinningAllowed: boolean;
  iosShieldsRequired: boolean;
  guidedAccess: GuidedAccessRequirement;
  maxSessionMinutes: number;
  breakAllowance: { count: number; minutes: number };
  releaseRoles: FocusReleaseRole[];
  offlinePolicyLifetimeHours: number;
  minAppVersion: string;
  minAivoosVersion: string;
  accessibilityAllowances: FocusAccessibilityAllowance[];
  schedule: FocusScheduleWindow[];
  notificationBehavior: FocusNotificationBehavior;
}

export const FOCUS_POLICY_LIMITS = {
  maxSessionMinutes: { min: 5, max: 120 },
  breakCount: { min: 0, max: 6 },
  breakMinutes: { min: 1, max: 15 },
  offlinePolicyLifetimeHours: { min: 1, max: 24 * 14 },
} as const;

export type FocusPolicyScope = "parent" | "fleet" | `pool:${string}`;

export interface EffectiveFocusPolicy {
  scope: FocusPolicyScope;
  version: number;
  /** sha256 of the sorted-key JSON config; device MUST verify. */
  checksum: string;
  generatedAt: string;
  validUntil: string;
  config: FocusPolicyConfig;
}

/* ------------------------------------------------------------------ */
/* commands.ts mirror (subset)                                          */
/* ------------------------------------------------------------------ */

export type DeviceCommandState =
  | "queued"
  | "dispatching"
  | "provider_accepted"
  | "delivered"
  | "device_acknowledged"
  | "executing"
  | "completed"
  | "retrying"
  | "timed_out"
  | "failed"
  | "cancelled";

/* ------------------------------------------------------------------ */
/* protocol.ts mirror                                                   */
/* ------------------------------------------------------------------ */

export const FOCUS_PROTOCOL_VERSION = 2 as const;

export interface FocusCapabilityReport {
  platform: FocusDevicePlatform;
  managementMode: DeviceManagementMode;
  capability: FocusCapability;
  capabilityStatus: FocusCapabilityStatus;
  isDeviceOwner: boolean;
  lockTaskModeState: AndroidLockTaskModeState | null;
  iosAuthorization: IosFocusAuthorizationStatus | null;
  guidedAccess: GuidedAccessState | null;
  /** iOS Family Controls selection COUNTS only — identities stay on-device. */
  iosSelection: { apps: number; categories: number; domains: number } | null;
  appVersion: string;
  appBuild: string;
  osVersion: string;
  aivoosVersion: string | null;
  securityPatch: string | null;
  lastFocusTestAt: string | null;
  lastFocusTestPassed: boolean | null;
}

export interface FocusSessionStartRequest {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  clientOperationId: string;
  learnerId: string;
  sessionType: ProtectedSessionType;
  sessionRef: string;
  requestedCapability: FocusCapability;
  verifiedCapability: FocusCapability;
  policyVersion: number;
  policyChecksum: string;
  startedAt: string;
  localDeadline: string;
}

export interface FocusSessionStartResponse {
  serverSessionId: string;
  replayed: boolean;
  settledOutcome: FocusTerminalOutcome | null;
  serverTime: string;
}

export type FocusTerminalOutcome = "completed" | "released" | "expired" | "overridden";

export interface FocusSessionTerminalRequest {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  clientOperationId: string;
  serverSessionId: string | null;
  outcome: FocusTerminalOutcome;
  reason: FocusReleaseReason;
  releaseVerified: boolean;
  occurredAt: string;
  /** Echo of the start envelope so a lost start can be reconstructed. */
  start: Omit<FocusSessionStartRequest, "protocolVersion"> | null;
}

export interface FocusSessionTerminalResponse {
  serverSessionId: string;
  settled: true;
  outcome: FocusTerminalOutcome;
  serverTime: string;
}

export interface FocusDeviceCommand {
  id: string;
  kind: "focus_release" | "focus_policy_refresh" | "focus_reverify" | "focus_quarantine";
  state: DeviceCommandState;
  issuedAt: string;
  payload: Record<string, string | number | boolean | null>;
}

export interface FocusSyncRequest {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  capabilityReport: FocusCapabilityReport;
  activeClientOperationId: string | null;
  commandCursor: string | null;
  appliedPolicyVersion: number | null;
  appliedPolicyChecksum: string | null;
}

export interface FocusSyncResponse {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  serverTime: string;
  entitlement: FocusEntitlementResolution;
  policy: EffectiveFocusPolicy | null;
  activeSession: {
    serverSessionId: string;
    clientOperationId: string;
    state: string;
    localDeadline: string;
  } | null;
  commands: FocusDeviceCommand[];
  commandCursor: string | null;
}
