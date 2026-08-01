/**
 * AIVO Focus wire shapes — the parent Focus Center + learner lesson-shell
 * reads of the guardian-scoped routes under
 * /api/parent/learners/:learnerId/focus/** and the learner-scoped
 * /api/learn/focus/session.
 *
 * These mirror the server view objects (services/focus/*.ts) 1:1. All state
 * vocabulary comes from @aivo/focus-contract — the UI must translate through
 * the contract enums (capabilityLabelKey etc.), never re-declare strings.
 */

/** One linked device row (GET …/focus/devices). Counts only — never app identities. */
export interface FocusDeviceWire {
  id: string;
  name: string;
  platform: string; // FocusDevicePlatform
  deviceClass: string; // FocusDeviceClass
  managementMode: string; // DeviceManagementMode
  capability: string; // FocusCapability
  capabilityStatus: string; // FocusCapabilityStatus
  needsAttentionReason: string | null; // CapabilityAttentionReason
  entitlementSource: string; // FocusEntitlementSource
  setupState: string; // DevicePairingState vocabulary
  appVersion: string;
  osVersion: string;
  aivoosVersion: string | null;
  lastFocusTestAt: string | null;
  lastFocusTestPassed: boolean | null;
  lastHeartbeatAt: string | null;
  linkedAt: string;
  /** iOS Family Controls authorization (IosFocusAuthorizationStatus) — null off-iOS. */
  iosAuthorization?: string | null;
  /** Guided Access observation (GuidedAccessState) — informational. */
  guidedAccess?: string | null;
  /** Android lock-task truth (AndroidLockTaskModeState) — PINNED is never LOCKED. */
  lockTaskState?: string | null;
  isDeviceOwner?: boolean;
  /** iOS shield selection COUNTS only (identities stay on the device). */
  iosSelection?: { apps: number; categories: number; domains: number } | null;
  /** Policy identity the device last reported as applied (drawer detail). */
  policyVersionApplied?: number | null;
  policyChecksumApplied?: string | null;
}

/** Parent policy view (GET/PUT …/focus/policy). config is FocusPolicyConfig. */
export interface FocusPolicyWire {
  learnerId: string;
  version: number;
  checksum: string;
  config: unknown;
  updatedAt: string;
}

/** Pairing view (GET/POST …/focus/pairing). */
export interface FocusPairingWire {
  id: string;
  learnerId: string;
  state: string; // DevicePairingState
  expiresAt: string;
  deviceId: string | null;
  device: { name: string; platform: string; managementMode: string; capability: string } | null;
  reassignFromLearnerId: string | null;
  createdAt: string;
}

export interface FocusPairingMintWire {
  pairing: FocusPairingWire;
  /** Shown exactly once — the QR carries the same value. */
  code: string;
}

/** Remote release command view (POST/GET …/devices/:deviceId/release). */
export interface FocusReleaseWire {
  id: string;
  deviceId: string;
  sessionId: string | null;
  requestedBy: string;
  requestedRole: string;
  state: string; // FocusReleaseCommandState
  detail: string;
  requestedAt: string;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  verifiedAt: string | null;
  completedAt: string | null;
}

/** Offline recovery challenge (POST …/devices/:deviceId/recovery). */
export interface FocusRecoveryWire {
  challengeId: string;
  /** Full signed token (the QR content) — shown exactly once, never logged. */
  token: string;
  expiresAt: string;
}

/** Server Focus session view (services/focus/sessions.ts FocusSessionView). */
export interface FocusSessionWire {
  id: string;
  clientOperationId: string;
  deviceId: string;
  learnerId: string;
  sessionType: string; // ProtectedSessionType
  sessionRef: string;
  entitlementSource: string;
  requestedCapability: string; // FocusCapability
  verifiedCapability: string | null; // FocusCapability — platform truth, never assumed
  policyVersion: number;
  policyChecksum: string;
  state: "active" | "settled";
  outcome: string | null; // FocusTerminalOutcome
  releaseReason: string | null; // FocusReleaseReason
  startedAt: string;
  localDeadline: string;
  settledAt: string | null;
}

/** GET …/focus/sessions — active sessions (per linked device) + recent history. */
export interface FocusSessionsWire {
  active: FocusSessionWire[];
  history: FocusSessionWire[];
}

/** GET /api/learn/focus/session?learnerId= — the learner-facing lightweight read. */
export interface LearnerFocusSessionWire {
  active: FocusSessionWire | null;
}
