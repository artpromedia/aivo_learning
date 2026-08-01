/**
 * The ONE cross-platform Focus session state machine (Phase 8). Every
 * platform (Aivo Pad, managed Android, standard Android, iOS, in-app-only)
 * drives the same durable machine; platform differences live in which
 * engagement/verification steps are reachable, never in parallel booleans.
 */

import type { FocusCapability } from "./capability.js";
import type { FocusEntitlementSource } from "./entitlement.js";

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

/**
 * Allowed transitions. Begin/complete/release/expiry/override/recovery are
 * serialized by the runner — a transition not listed here is a bug, and the
 * runner must surface it (never swallow) then route to `recovery_required`.
 */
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

/**
 * Protected session types (Phase 14). Every guided learner activity flows
 * through the ONE shared protected-session adapter with one of these types;
 * list/browsing screens are never protected unless policy says so.
 */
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

/** Why a session ended (persisted on the terminal record; audited). */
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

/**
 * The durable client-side session record (Phase 8). Persisted across
 * process death; `clientOperationId` is the idempotency identity for the
 * whole start→terminal exchange even when the server session id was never
 * received.
 */
export interface PersistedFocusSession {
  /** UUID minted at start; identity for idempotent server settlement. */
  clientOperationId: string;
  tenantId: string;
  learnerId: string;
  deviceId: string;
  sessionType: ProtectedSessionType;
  /** Real lesson/homework/quiz/assessment session reference. */
  sessionRef: string;
  entitlementSource: FocusEntitlementSource;
  /** Capability the policy asked for. */
  requestedCapability: FocusCapability;
  /** Capability the platform actually VERIFIED (never assumed). */
  verifiedCapability: FocusCapability | null;
  policyVersion: number;
  policyChecksum: string;
  /** Epoch ms. */
  startedAt: number;
  /** Epoch ms — local hard deadline (max duration + tolerance). */
  localDeadline: number;
  /** Server lock-session id once registration succeeded; null until then. */
  serverSessionId: string | null;
  state: FocusSessionState;
  releaseReason: FocusReleaseReason | null;
  /** Retry bookkeeping for server registration / terminal settlement. */
  retry: { attempts: number; nextAttemptAt: number | null };
  /** Epoch ms of the last successful server reconciliation. */
  lastReconciledAt: number | null;
  /**
   * Authorization snapshot at engage time (iOS authorization status,
   * Android device-owner flag, lock-task mode). Stored so recovery and
   * audit reflect what was true at start, not what is true now.
   */
  authorizationSnapshot: Record<string, string | boolean | number | null>;
}
