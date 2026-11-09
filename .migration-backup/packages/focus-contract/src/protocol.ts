/**
 * Focus device protocol v2 (Phase 9) — idempotent, out-of-order-safe wire
 * contract between the device agent and the server. Protocol v1 is the
 * legacy Aivo Pad lock-session exchange; both are served during rollout.
 *
 * Idempotency rules:
 *  - `clientOperationId` identifies one session across start + terminal.
 *  - A terminal event settles its operation even when the start response
 *    was lost (the server upserts the start from the terminal envelope).
 *  - Replays return the settled result; queued starts are never deleted
 *    merely because no response was received.
 */

import type {
  FocusCapability,
  FocusCapabilityStatus,
  AndroidLockTaskModeState,
  IosFocusAuthorizationStatus,
  GuidedAccessState,
  DeviceManagementMode,
  FocusDevicePlatform,
} from "./capability.js";
import type {
  FocusNativeReleaseEvidence,
  FocusReleaseReason,
  FocusTerminalOutcomeMirror,
  ProtectedSessionType,
} from "./session.js";
import type { FocusEntitlementResolution } from "./entitlement.js";
import type { EffectiveFocusPolicy } from "./policy.js";
import type { DeviceCommandState } from "./commands.js";

export const FOCUS_PROTOCOL_VERSION = 2 as const;

/** Device → server capability report (privacy: counts only, no tokens). */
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

/** POST focus session start. */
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
  /** True when this start replayed an already-settled operation. */
  replayed: boolean;
  /** Set when the operation already settled terminally. */
  settledOutcome: FocusTerminalOutcome | null;
  serverTime: string;
}

export type FocusTerminalOutcome = "completed" | "released" | "expired" | "overridden";

/**
 * Compile-time pin: session.ts restates this union (it is the lower layer
 * and cannot import protocol.ts). If either side gains a member without the
 * other, these two assignments stop type-checking.
 */
type _TerminalOutcomePinA = FocusTerminalOutcomeMirror extends FocusTerminalOutcome ? true : never;
type _TerminalOutcomePinB = FocusTerminalOutcome extends FocusTerminalOutcomeMirror ? true : never;
export type FocusTerminalOutcomePinned = _TerminalOutcomePinA & _TerminalOutcomePinB;

/** POST focus session terminal event (complete/release/expire/override). */
export interface FocusSessionTerminalRequest {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  clientOperationId: string;
  /** Null when the start response was lost — server settles by operation. */
  serverSessionId: string | null;
  outcome: FocusTerminalOutcome;
  reason: FocusReleaseReason;
  /**
   * Whether the platform release was VERIFIED at the moment of settlement
   * (platform truth). False means the device could not confirm the release;
   * the server records that honestly and NEVER normalizes it to true.
   */
  releaseVerified: boolean;
  /**
   * The tri-state evidence behind `releaseVerified`. Optional on the wire so
   * envelopes queued by an older build still settle; absent is read as
   * "unknown" when releaseVerified is false, "released" when it is true.
   */
  releaseEvidence?: FocusNativeReleaseEvidence;
  /** How many native release attempts produced this evidence (optional). */
  releaseAttempts?: number;
  occurredAt: string;
  /** Echo of the start envelope so a lost start can be reconstructed. */
  start: Omit<FocusSessionStartRequest, "protocolVersion"> | null;
}

export interface FocusSessionTerminalResponse {
  serverSessionId: string;
  settled: true;
  outcome: FocusTerminalOutcome;
  /**
   * The server's recorded release verification AFTER this write. A device
   * that submitted releaseVerified:false reads false back: the server never
   * upgrades an unverified terminal on its own, only a later terminal that
   * actually carries verified evidence for the same clientOperationId does.
   */
  releaseVerified: boolean;
  /**
   * True while the server holds an unverified release for this operation —
   * the device must stay in recovery_required and keep the adult recovery
   * channel open. Never true once verified evidence has landed.
   */
  recoveryRequired: boolean;
  serverTime: string;
}

/** A command delivered through sync (poll) or push reconciliation. */
export interface FocusDeviceCommand {
  id: string;
  kind: "focus_release" | "focus_policy_refresh" | "focus_reverify" | "focus_quarantine";
  state: DeviceCommandState;
  issuedAt: string;
  payload: Record<string, string | number | boolean | null>;
}

/** Device → server sync request (heartbeat + reconciliation). */
export interface FocusSyncRequest {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  capabilityReport: FocusCapabilityReport;
  activeClientOperationId: string | null;
  commandCursor: string | null;
  /** Applied policy identity so the server can detect checksum drift. */
  appliedPolicyVersion: number | null;
  appliedPolicyChecksum: string | null;
}

/** Server → device sync response (Phase 10 envelope). */
export interface FocusSyncResponse {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  serverTime: string;
  entitlement: FocusEntitlementResolution;
  policy: EffectiveFocusPolicy | null;
  /** Server view of the device's active session, if any. */
  activeSession: {
    serverSessionId: string;
    clientOperationId: string;
    state: string;
    localDeadline: string;
  } | null;
  commands: FocusDeviceCommand[];
  commandCursor: string | null;
  /**
   * Settled sessions on this device whose release was never VERIFIED — the
   * server's view of the recovery queue, so a device that lost (or already
   * cleared) its local record still learns it has an operation to finish.
   * Optional on the wire: older servers omit it, and absence means only
   * "the server did not say", never "nothing is stranded".
   */
  awaitingRecovery?: Array<{
    serverSessionId: string;
    clientOperationId: string;
    settledAt: string | null;
  }>;
}
