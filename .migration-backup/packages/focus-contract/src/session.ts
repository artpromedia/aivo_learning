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
  // released → quarantined: the platform release VERIFIED and the device
  // additionally stops claiming protection until it passes a fresh check.
  // Quarantine is reachable only through a verified release, never as a
  // substitute for one.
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
  | "recovery"
  | "quarantined"
  /** The server DEFINITIVELY refused the start (kill switch, revoked
   *  entitlement, wrong learner, rollout off, invalid policy) after local
   *  protection had already engaged (ENGAGE FIRST): the machine settles the
   *  freshly applied protection instead of retrying a refused admission
   *  offline (audit F06). */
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
 * Native release evidence — the ONLY vocabulary a settlement may reason
 * about. Deliberately tri-state: "unknown" is NOT a synonym for "released".
 *
 *  - "released": the platform is observably no longer protecting, either
 *    because the session was guard-only (nothing platform-side existed) or
 *    because a native read said so.
 *  - "held": the platform is observably STILL protecting.
 *  - "unknown": nobody can say. A missing native adapter, a throwing native
 *    call, or a state query that cannot answer all collapse here — and
 *    "unknown" settles exactly like "held": recovery_required, never
 *    released, never idle.
 */
export type FocusNativeReleaseEvidence = "released" | "held" | "unknown";

/** Evidence values that permit a verified release claim. */
export function releaseEvidenceIsVerified(
  evidence: FocusNativeReleaseEvidence | null,
): boolean {
  return evidence === "released";
}

/**
 * How the evidence was obtained. `no_adapter` records the P0 case the
 * old code silently reported as success: a native capability with no
 * matching native module in this build/process.
 */
export type FocusReleaseChannel = "guard_only" | "android" | "ios" | "no_adapter";

/**
 * One durable record of ONE native release attempt. The settlement
 * primitive appends one of these per attempt so a device that dies
 * mid-release still carries the evidence trail into recovery, and the
 * operator console can see what the platform actually said.
 */
export interface FocusReleaseAttemptRecord {
  /** 1-based attempt number within this settlement. */
  attempt: number;
  /** Epoch ms when the attempt finished. */
  at: number;
  channel: FocusReleaseChannel;
  evidence: FocusNativeReleaseEvidence;
  /**
   * What the release CALL itself reported (Android released/verified, iOS
   * !shieldActive), or null when it threw or was never made.
   */
  reported: boolean | null;
  /**
   * What the INDEPENDENT state query reported: true = still protected,
   * false = clear, null = the platform could not answer.
   */
  probed: boolean | null;
  /** Short error tag when a native call threw; never a raw message. */
  error: string | null;
}

/**
 * The durable settlement intent. Written BEFORE the first native attempt so
 * a process death mid-release resumes the SAME settlement (same
 * clientOperationId, same outcome) instead of inventing a new one, and so
 * duplicate release commands collapse onto one operation.
 */
export interface FocusSettlementRecord {
  outcome: FocusTerminalOutcomeMirror;
  reason: FocusReleaseReason;
  /** Where the session lands once the release is VERIFIED. */
  disposition: "idle" | "quarantined";
  /** Epoch ms the settlement was first opened. */
  openedAt: number;
  /** Total native attempts made across every resumption. */
  attempts: number;
  /** True once a terminal envelope has been sent or durably queued. */
  terminalSubmitted: boolean;
  /** releaseVerified carried on the LAST submitted terminal envelope. */
  terminalReleaseVerified: boolean | null;
}

/**
 * Local mirror of protocol.ts's FocusTerminalOutcome. session.ts is the
 * lower layer (protocol.ts imports from here), so the union is restated
 * rather than imported; protocol.ts pins the two together.
 */
export type FocusTerminalOutcomeMirror = "completed" | "released" | "expired" | "overridden";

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
  /**
   * Why the session is (or fell) degraded, persisted so a drop that happens
   * during a break survives process death instead of evaporating.
   */
  degradedCause: FocusDegradationCause | null;
  /**
   * TRUE once a native engage/re-engage call has been ISSUED for this
   * session — set before the call, because even a throwing call may have
   * asserted platform protection. A session that ever asserted must PROBE
   * the platform at settlement no matter what its capability later degraded
   * to: a pin confirmed after a fallback, or a shield the OS kept, is
   * exactly what the degraded shortcut would otherwise walk past.
   */
  platformAsserted: boolean;
  /**
   * The last native release evidence recorded for this session. null means
   * no release has been attempted yet. A session may NOT reach idle while
   * this is "held" or "unknown" and the capability is platform-backed.
   */
  nativeReleaseEvidence: FocusNativeReleaseEvidence | null;
  /**
   * Bounded ledger of native release attempts (most recent last). Trimmed
   * by the device store before the identity fields are ever touched.
   */
  releaseAttempts: FocusReleaseAttemptRecord[];
  /** Open settlement intent, or null when no terminal path is running. */
  settlement: FocusSettlementRecord | null;
  /**
   * Who owns the NATIVE platform protection for this session (audit F08).
   *
   *  - "machine" (default): the FocusSessionMachine asserts, re-engages and
   *    releases the platform protection itself, and its settlement demands
   *    native release evidence.
   *  - "external": another controller — today the legacy v1 Lesson Lock
   *    stack on managed Pads, whose completion-only keep semantics are
   *    byte-for-byte preserved — owns the native lock. The machine only
   *    OBSERVES the platform tier for honest display, never engages or
   *    releases it, and its settlement covers the internal guard scope
   *    only: two controllers must never independently release (or keep
   *    alive) the same OS lock.
   */
  nativeOwner: "machine" | "external";
}

/** How many release attempts a persisted session keeps. */
export const FOCUS_RELEASE_ATTEMPT_LEDGER_LIMIT = 5;

/**
 * Normalize a persisted record read back from device storage. Records
 * written by an older build lack the release-evidence fields, and a
 * partially corrupted record may carry the wrong shapes. Both must load as
 * a SAFE record rather than crashing or silently claiming verification:
 * missing evidence normalizes to null, which reads as "unknown" everywhere
 * a decision is made.
 *
 * Returns null when the record has no usable idempotency identity — there
 * is nothing truthful to recover, and inventing one would break settlement.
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
      (outcome === "completed" || outcome === "released" || outcome === "expired" || outcome === "overridden") &&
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
    entitlementSource: str(r.entitlementSource, "none") as PersistedFocusSession["entitlementSource"],
    requestedCapability: str(
      r.requestedCapability,
      "in_app_focus_only",
    ) as PersistedFocusSession["requestedCapability"],
    verifiedCapability:
      typeof r.verifiedCapability === "string"
        ? (r.verifiedCapability as PersistedFocusSession["verifiedCapability"])
        : null,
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
    // Legacy records (no flag) default FAIL-CLOSED: a native requested
    // capability is assumed asserted, so the settlement probes rather than
    // shortcuts. Probing an unasserted platform is harmless (the OS answers
    // "nothing held"); shortcutting an asserted one is the P0.
    platformAsserted:
      typeof r.platformAsserted === "boolean"
        ? r.platformAsserted
        : r.requestedCapability !== "in_app_focus_only" && r.requestedCapability !== "unavailable",
    nativeReleaseEvidence: evidence,
    releaseAttempts: attempts,
    settlement,
    // Legacy records (no field) default to "machine" — the FAIL-CLOSED
    // owner: a machine-owned settlement probes and demands evidence, while
    // wrongly assuming "external" would skip the release obligations.
    nativeOwner: r.nativeOwner === "external" ? "external" : "machine",
  };
}
