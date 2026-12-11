/**
 * AIVO Focus wire shapes: the parent Focus Center + learner lesson-shell
 * reads of the guardian-scoped routes under
 * /api/parent/learners/:learnerId/focus/** and the learner-scoped
 * /api/learn/focus/session.
 *
 * These mirror the server view objects (services/focus/*.ts) 1:1. All state
 * vocabulary comes from @aivo/focus-contract: the UI must translate through
 * the contract enums (capabilityLabelKey etc.), never re-declare strings.
 */

/** One linked device row (GET …/focus/devices). Counts only, never app identities. */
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
  /** iOS Family Controls authorization (IosFocusAuthorizationStatus): null off-iOS. */
  iosAuthorization?: string | null;
  /** Guided Access observation (GuidedAccessState): informational. */
  guidedAccess?: string | null;
  /** Android lock-task truth (AndroidLockTaskModeState): PINNED is never LOCKED. */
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
  /** Shown exactly once: the QR carries the same value. */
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
  /** Full signed token (the QR content): shown exactly once, never logged. */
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
  verifiedCapability: string | null; // FocusCapability: platform truth, never assumed
  policyVersion: number;
  policyChecksum: string;
  state: "active" | "settled";
  outcome: string | null; // FocusTerminalOutcome
  releaseReason: string | null; // FocusReleaseReason
  /** Device-verified release truth (null = pre-column row / no terminal yet). */
  releaseVerified: boolean | null;
  releaseEvidence: string | null; // FocusNativeReleaseEvidence
  releaseAttempts: number;
  quarantined: boolean;
  /** Settled but the release was never verified: the adult channel is open. */
  recoveryRequired: boolean;
  startedAt: string;
  localDeadline: string;
  settledAt: string | null;
  releaseVerifiedAt: string | null;
}

/** GET …/focus/sessions: active sessions (per linked device) + recent history. */
export interface FocusSessionsWire {
  active: FocusSessionWire[];
  history: FocusSessionWire[];
}

/**
 * The learner-facing reading of Focus truth (design handoff D8, board 3g).
 *
 * A SIBLING of `active`, never extra keys on it. `active.state` is the
 * transport lifecycle ("active" | "settled") that `isSessionCurrentlyProtected`
 * compares against, so the eight-state learner vocabulary lives here instead,
 * where it cannot silently disable a navigation guard.
 *
 * Every value arrives as a plain string, exactly like `verifiedCapability`
 * above: the closed vocabularies live in @/lib/focus/guard, which narrows this
 * shape and renders NOTHING for a value a newer backend invented. `releasedBy`
 * and `degradedReason` are null when the server has no evidence, and null must
 * reach the screen as an absent line, never as a guessed one.
 */
export interface LearnerFocusWire {
  /** LearnerFocusState: engaged | break | released | degraded | recovery_required | quarantine | offline_expiry | adult_release. */
  state: string;
  /** LearnerFocusScope: tab | app_pinned | managed_device. The ceiling on what the copy may claim. */
  scope: string;
  engagedAt: string;
  expiresAt: string;
  /** FocusReleaseRole of the adult who asked for the release; null when nobody did. */
  releasedBy: string | null;
  /** LearnerFocusDegradedReason; null when protection is running as asked. */
  degradedReason: string | null;
  /** When the session settled, for the ended states; null while it is live. */
  settledAt: string | null;
}

/**
 * THIS browser's own Focus session (audit F10). Scope is always "tab" — the
 * ceiling a browser can honestly claim — and the ids let the client bind
 * reconcile/terminal calls and per-activity ownership.
 */
export interface BrowserFocusWire extends LearnerFocusWire {
  sessionId: string;
  sessionRef: string;
  sessionType: string;
}

/** One linked device's LIVE session, attributed to that device (audit F10). */
export interface RemoteFocusDeviceWire {
  deviceId: string;
  deviceName: string;
  platform: string;
  learnerFocus: LearnerFocusWire;
}

/** GET /api/learn/focus/session?learnerId=: the learner-facing lightweight read. */
export interface LearnerFocusSessionWire {
  active: FocusSessionWire | null;
  /**
   * D8. Optional on the wire so an older server (or a topology with no Focus
   * data at all) is a normal answer rather than a parse failure: absent and
   * null both mean "no learner-facing focus state to show".
   *
   * NOTE (F10): this is the linked-DEVICE reading. The web surface's own
   * chip and guard bind to `browser`; this feeds the remote-devices panel.
   */
  learnerFocus?: LearnerFocusWire | null;
  /** THIS browser's session. Optional: an older server simply has none. */
  browser?: BrowserFocusWire | null;
  /** Every linked device's live session, attributed. Optional (older server). */
  devices?: RemoteFocusDeviceWire[];
}

/** Server-derived tab presence for an active browser Focus session. */
export type BrowserFocusPresenceState = "in_lesson" | "last_seen" | "left";

export interface BrowserFocusPresenceWire {
  state: BrowserFocusPresenceState;
  /** ISO timestamp anchored to this state (leftAt when left via pagehide, else lastSeenAt). */
  sinceAt: string;
}

/** POST /api/learn/focus/browser-session responses. */
export interface BrowserFocusSessionViewWire {
  id: string;
  learnerId: string;
  operationId: string;
  browserContextId: string;
  sessionType: string;
  sessionRef: string;
  scope: "tab";
  state: "active" | "settled";
  outcome: "completed" | "released" | "expired" | "superseded" | null;
  releaseReason: string | null;
  lockMode: "save_and_exit" | "strict";
  releaseRequestedAt: string | null;
  releasedBy: { actorId: string; role: string } | null;
  startedAt: string;
  localDeadline: string;
  lastSeenAt: string;
  /** When the tab reported leaving via pagehide; cleared on the next same-context reconcile. */
  leftAt?: string | null;
  /** Server-derived presence state for active sessions; null when settled. */
  presence?: BrowserFocusPresenceWire | null;
  settledAt: string | null;
}
