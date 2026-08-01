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
import type { FocusReleaseReason, ProtectedSessionType } from "./session.js";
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

/** POST focus session terminal event (complete/release/expire/override). */
export interface FocusSessionTerminalRequest {
  protocolVersion: typeof FOCUS_PROTOCOL_VERSION;
  clientOperationId: string;
  /** Null when the start response was lost — server settles by operation. */
  serverSessionId: string | null;
  outcome: FocusTerminalOutcome;
  reason: FocusReleaseReason;
  /** Capability verified at the moment of release (platform truth). */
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
}
