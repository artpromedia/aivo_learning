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
  engaging_internal_guard: [
    "engaging_platform_protection",
    "registering_server",
    "releasing_platform",
    "idle",
  ],
  engaging_platform_protection: [
    "awaiting_platform_confirmation",
    "platform_verified",
    "degraded",
    "releasing_platform",
    "recovery_required",
    "idle",
  ],
  awaiting_platform_confirmation: [
    "platform_verified",
    "degraded",
    "releasing_platform",
    "recovery_required",
    "idle",
  ],
  platform_verified: ["registering_server", "releasing_platform", "recovery_required"],
  registering_server: ["active", "releasing_platform", "recovery_required"],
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
  break: [
    "active",
    "degraded",
    "release_requested",
    "releasing_platform",
    "expired",
    "recovery_required",
    "quarantined",
  ],
  release_requested: [
    "release_delivered",
    "releasing_platform",
    "active",
    "degraded",
    "expired",
    "recovery_required",
  ],
  release_delivered: ["releasing_platform", "expired", "recovery_required"],
  releasing_platform: ["released", "release_verification_failed"],
  release_verification_failed: ["releasing_platform", "recovery_required", "quarantined"],
  released: ["idle", "quarantined"],
  expired: ["releasing_platform", "released", "recovery_required", "idle"],
  recovery_required: ["releasing_platform", "released", "quarantined", "idle"],
  quarantined: ["releasing_platform", "recovery_required", "idle"],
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
  | "recovery"
  | "quarantined"
  /** Definitive server admission refusal settled the freshly applied
   *  protection (audit F06) — never an offline retry. */
  | "admission_denied";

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
  "quarantined",
  "admission_denied",
];

/**
 * Why a running session lost the protection tier it engaged at, or never
 * reached it. Persisted on the session so a device that dies mid-break
 * still knows WHY it is degraded when it comes back, instead of silently
 * re-claiming the tier the platform already dropped.
 */
export type FocusDegradationCause =
  | "pinning_exited"
  | "shield_removed"
  | "permission_lost"
  | "guided_access_ended"
  | "external_release"
  | "engage_fallback";

export const FOCUS_DEGRADATION_CAUSES: readonly FocusDegradationCause[] = [
  "pinning_exited",
  "shield_removed",
  "permission_lost",
  "guided_access_ended",
  "external_release",
  "engage_fallback",
];

export function isFocusDegradationCause(value: string): value is FocusDegradationCause {
  return (FOCUS_DEGRADATION_CAUSES as readonly string[]).includes(value);
}

/**
 * Native release evidence (contract session.ts). Tri-state on purpose:
 * "unknown" is NOT a synonym for "released" and settles the same way
 * "held" does — recovery_required, never released, never idle.
 */
export type FocusNativeReleaseEvidence = "released" | "held" | "unknown";

export function releaseEvidenceIsVerified(
  evidence: FocusNativeReleaseEvidence | null,
): boolean {
  return evidence === "released";
}

/** How the evidence was obtained (contract session.ts). */
export type FocusReleaseChannel = "guard_only" | "android" | "ios" | "no_adapter";

/** One durable record of ONE native release attempt (contract session.ts). */
export interface FocusReleaseAttemptRecord {
  attempt: number;
  at: number;
  channel: FocusReleaseChannel;
  evidence: FocusNativeReleaseEvidence;
  reported: boolean | null;
  probed: boolean | null;
  error: string | null;
}

/** Terminal outcome union (contract protocol.ts / session.ts mirror). */
export type FocusTerminalOutcomeMirror = "completed" | "released" | "expired" | "overridden";

/** The durable settlement intent (contract session.ts). */
export interface FocusSettlementRecord {
  outcome: FocusTerminalOutcomeMirror;
  reason: FocusReleaseReason;
  disposition: "idle" | "quarantined";
  openedAt: number;
  attempts: number;
  terminalSubmitted: boolean;
  terminalReleaseVerified: boolean | null;
}

/** How many release attempts a persisted session keeps (contract session.ts). */
export const FOCUS_RELEASE_ATTEMPT_LEDGER_LIMIT = 5;

/** Bounded native-release retry policy (contract release.ts). */
export const FOCUS_RELEASE_RETRY = {
  maxAttempts: 3,
  backoffMs: [0, 250, 1000],
} as const;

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
  /**
   * Why the session is (or fell) degraded, persisted so a drop that happens
   * during a break survives process death instead of evaporating.
   */
  degradedCause: FocusDegradationCause | null;
  /** True once a native engage was ISSUED (set before the call). */
  platformAsserted: boolean;
  /** Last native release evidence; null = never attempted (reads unknown). */
  nativeReleaseEvidence: FocusNativeReleaseEvidence | null;
  /** Bounded ledger of native release attempts (most recent last). */
  releaseAttempts: FocusReleaseAttemptRecord[];
  /** Open settlement intent, or null when no terminal path is running. */
  settlement: FocusSettlementRecord | null;
  /**
   * Who owns the NATIVE platform protection (audit F08): "machine" = the
   * FocusSessionMachine asserts/releases it and demands release evidence;
   * "external" = the legacy v1 Lesson Lock stack owns the lock and the
   * machine only observes — its settlement covers the guard scope only.
   */
  nativeOwner: "machine" | "external";
}

/**
 * Normalize a persisted record read back from device storage (contract
 * session.ts). Records written by an older build lack the release-evidence
 * fields and a partially corrupted record may carry the wrong shapes; both
 * must load as a SAFE record. Missing evidence normalizes to null, which
 * reads as "unknown" wherever a release decision is made.
 *
 * Returns null when the record has no usable idempotency identity.
 */
export function normalizePersistedFocusSession(
  raw: unknown,
): PersistedFocusSession | null {
  if (!raw || typeof raw !== "object") return null;
  const r = raw as Record<string, unknown>;
  if (typeof r.clientOperationId !== "string" || r.clientOperationId.length === 0) return null;
  if (typeof r.state !== "string" || !isFocusSessionState(r.state)) return null;
  if (typeof r.sessionType !== "string" || !isProtectedSessionType(r.sessionType)) return null;

  const num = (value: unknown, fallback: number): number =>
    typeof value === "number" && Number.isFinite(value) ? value : fallback;
  const str = (value: unknown, fallback: string): string =>
    typeof value === "string" ? value : fallback;

  const evidence =
    r.nativeReleaseEvidence === "released" ||
    r.nativeReleaseEvidence === "held" ||
    r.nativeReleaseEvidence === "unknown"
      ? (r.nativeReleaseEvidence as FocusNativeReleaseEvidence)
      : null;

  const attempts: FocusReleaseAttemptRecord[] = Array.isArray(r.releaseAttempts)
    ? (r.releaseAttempts as unknown[])
        .filter(
          (a): a is Record<string, unknown> =>
            !!a && typeof a === "object" && typeof (a as { at?: unknown }).at === "number",
        )
        .map((a) => ({
          attempt: num(a.attempt, 0),
          at: num(a.at, 0),
          channel:
            a.channel === "android" || a.channel === "ios" || a.channel === "no_adapter"
              ? (a.channel as FocusReleaseChannel)
              : "guard_only",
          evidence:
            a.evidence === "released" || a.evidence === "held"
              ? (a.evidence as FocusNativeReleaseEvidence)
              : "unknown",
          reported: typeof a.reported === "boolean" ? a.reported : null,
          probed: typeof a.probed === "boolean" ? a.probed : null,
          error: typeof a.error === "string" ? a.error : null,
        }))
        .slice(-FOCUS_RELEASE_ATTEMPT_LEDGER_LIMIT)
    : [];

  const rawSettlement = r.settlement;
  let settlement: FocusSettlementRecord | null = null;
  if (rawSettlement && typeof rawSettlement === "object") {
    const sRec = rawSettlement as Record<string, unknown>;
    const outcome = sRec.outcome;
    const reason = sRec.reason;
    if (
      (outcome === "completed" ||
        outcome === "released" ||
        outcome === "expired" ||
        outcome === "overridden") &&
      typeof reason === "string" &&
      (FOCUS_RELEASE_REASONS as readonly string[]).includes(reason)
    ) {
      settlement = {
        outcome: outcome as FocusTerminalOutcomeMirror,
        reason: reason as FocusReleaseReason,
        disposition: sRec.disposition === "quarantined" ? "quarantined" : "idle",
        openedAt: num(sRec.openedAt, 0),
        attempts: num(sRec.attempts, attempts.length),
        terminalSubmitted: sRec.terminalSubmitted === true,
        terminalReleaseVerified:
          typeof sRec.terminalReleaseVerified === "boolean" ? sRec.terminalReleaseVerified : null,
      };
    }
  }

  const retry = r.retry as { attempts?: unknown; nextAttemptAt?: unknown } | undefined;
  const releaseReason =
    typeof r.releaseReason === "string" &&
    (FOCUS_RELEASE_REASONS as readonly string[]).includes(r.releaseReason)
      ? (r.releaseReason as FocusReleaseReason)
      : null;

  return {
    clientOperationId: r.clientOperationId,
    tenantId: str(r.tenantId, ""),
    learnerId: str(r.learnerId, ""),
    deviceId: str(r.deviceId, ""),
    sessionType: r.sessionType,
    sessionRef: str(r.sessionRef, ""),
    entitlementSource: str(r.entitlementSource, "none") as FocusEntitlementSource,
    requestedCapability: str(r.requestedCapability, "in_app_focus_only") as FocusCapability,
    verifiedCapability:
      typeof r.verifiedCapability === "string" ? (r.verifiedCapability as FocusCapability) : null,
    policyVersion: num(r.policyVersion, 0),
    policyChecksum: str(r.policyChecksum, ""),
    startedAt: num(r.startedAt, 0),
    localDeadline: num(r.localDeadline, 0),
    serverSessionId: typeof r.serverSessionId === "string" ? r.serverSessionId : null,
    state: r.state,
    releaseReason,
    retry: {
      attempts: num(retry?.attempts, 0),
      nextAttemptAt:
        typeof retry?.nextAttemptAt === "number" && Number.isFinite(retry.nextAttemptAt)
          ? retry.nextAttemptAt
          : null,
    },
    lastReconciledAt:
      typeof r.lastReconciledAt === "number" && Number.isFinite(r.lastReconciledAt)
        ? r.lastReconciledAt
        : null,
    authorizationSnapshot:
      r.authorizationSnapshot && typeof r.authorizationSnapshot === "object"
        ? (r.authorizationSnapshot as Record<string, string | boolean | number | null>)
        : {},
    degradedCause:
      typeof r.degradedCause === "string" && isFocusDegradationCause(r.degradedCause)
        ? r.degradedCause
        : null,
    // Legacy records default FAIL-CLOSED: native requested = assumed asserted.
    platformAsserted:
      typeof r.platformAsserted === "boolean"
        ? r.platformAsserted
        : r.requestedCapability !== "in_app_focus_only" && r.requestedCapability !== "unavailable",
    nativeReleaseEvidence: evidence,
    releaseAttempts: attempts,
    settlement,
    // Legacy records default to the FAIL-CLOSED owner: machine probes and
    // demands evidence; assuming external would skip release obligations.
    nativeOwner: r.nativeOwner === "external" ? "external" : "machine",
  };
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
  /**
   * Whether the platform release was VERIFIED at settlement. The server
   * records this honestly and NEVER normalizes false to true.
   */
  releaseVerified: boolean;
  /** Tri-state evidence behind releaseVerified (optional on the wire). */
  releaseEvidence?: FocusNativeReleaseEvidence;
  /** How many native release attempts produced this evidence. */
  releaseAttempts?: number;
  occurredAt: string;
  /** Echo of the start envelope so a lost start can be reconstructed. */
  start: Omit<FocusSessionStartRequest, "protocolVersion"> | null;
}

export interface FocusSessionTerminalResponse {
  serverSessionId: string;
  settled: true;
  outcome: FocusTerminalOutcome;
  /** The server's recorded release verification AFTER this write. */
  releaseVerified: boolean;
  /** True while the server holds an unverified release for this operation. */
  recoveryRequired: boolean;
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
  /** Server view of the device's settled-but-unverified operations. */
  awaitingRecovery?: Array<{
    serverSessionId: string;
    clientOperationId: string;
    settledAt: string | null;
  }>;
}

/* ------------------------------------------------------------------ */
/* pairing.ts mirror (subset — the redeem wire contract the device     */
/* engine speaks; audit F02/F07 repair)                                 */
/* ------------------------------------------------------------------ */

export const FOCUS_PAIRING_PROTOCOL_VERSION = 2 as const;

/**
 * Platforms a factory-fresh family device may claim when redeeming a code.
 * `aivoos` is deliberately absent: Pad/managed identity comes ONLY from the
 * server-controlled enrollment chain, never from a BYOD pairing claim.
 */
export const PAIRABLE_DEVICE_PLATFORMS = ["android", "ios"] as const;
export type PairableDevicePlatform = (typeof PAIRABLE_DEVICE_PLATFORMS)[number];

/**
 * POST /api/devices/focus/pair request. BYOD identity rides
 * `installationId` (an opaque UUID minted once on-device — see
 * lessonLock/deviceEnrollment.ts for the reset/reinstall semantics);
 * there is deliberately NO managementMode/serial field. `deviceId` +
 * bearer credentials mark the authenticated re-attach path.
 */
export interface FocusPairRequest {
  protocolVersion: typeof FOCUS_PAIRING_PROTOCOL_VERSION;
  code: string;
  installationId: string;
  platform: PairableDevicePlatform;
  model?: string;
  capabilityReport?: FocusCapabilityReport | null;
  deviceId?: string;
}

/**
 * POST /api/devices/focus/pair response. `deviceToken` is the wire name of
 * the device bearer credential (stored on-device under the existing
 * `aivo.device.enrollToken` secure key — same value, two names); it is
 * null when an already-enrolled device re-attached and its existing
 * credentials were preserved.
 */
export interface FocusPairResponse {
  pairingId: string;
  deviceId: string;
  deviceToken: string | null;
  state: "device_connected";
  learnerFirstName: string | null;
}

export type FocusPairParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const isPairRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isPairBoundedString = (v: unknown, max: number, min = 1): v is string =>
  typeof v === "string" && v.length >= min && v.length <= max;

/** Validate a pairing redeem response (device edge — never trust `as`). */
export function parseFocusPairResponse(value: unknown): FocusPairParseResult<FocusPairResponse> {
  if (!isPairRecord(value)) return { ok: false, error: "body: not an object" };
  if (!isPairBoundedString(value.pairingId, 64)) return { ok: false, error: "pairingId: not a string" };
  if (!isPairBoundedString(value.deviceId, 64)) return { ok: false, error: "deviceId: not a string" };
  if (value.deviceToken !== null && !isPairBoundedString(value.deviceToken, 256))
    return { ok: false, error: "deviceToken: not a string or null" };
  if (value.state !== "device_connected")
    return { ok: false, error: "state: expected device_connected" };
  if (value.learnerFirstName !== null && !isPairBoundedString(value.learnerFirstName, 80))
    return { ok: false, error: "learnerFirstName: not a string or null" };
  return {
    ok: true,
    value: {
      pairingId: value.pairingId,
      deviceId: value.deviceId,
      deviceToken: value.deviceToken ?? null,
      state: "device_connected",
      learnerFirstName: value.learnerFirstName ?? null,
    },
  };
}
