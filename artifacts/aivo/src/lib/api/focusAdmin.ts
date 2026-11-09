/**
 * AIVO Focus — district device console client (Phase 19).
 *
 * Owns the wire contract for the truthful fleet view served by GET
 * /api/devices (services/devices/service.ts type-imports these shapes so the
 * two can never drift) and the focus-aware policy round-trip. Kept as its own
 * module so the Focus console can evolve without touching the giant
 * lib/api/index.ts.
 *
 * Truthfulness contract: every field below maps to a persisted row —
 * enum keys + ISO timestamps only; ALL presentation (labels, relative times,
 * tints) happens client-side through i18n. Nothing here fabricates a status.
 */
import type { Result } from "@/lib/contracts/types";
import type { DevicePolicyConfig } from "@/lib/contracts/types";
import { apiUrl, authHeaders } from "./wire/base";

// ---------------------------------------------------------------------------
// Fleet wire types (server source of truth: services/devices/service.ts)
// ---------------------------------------------------------------------------

export interface FleetCounts {
  enrolled: number;
  offline: number;
  drift: number;
  compliant: number;
  locked: number;
  wiped: number;
  quarantined: number;
  needsAttention: number;
  /** null = empty fleet (no honest percentage exists). */
  checkedInPct: number | null;
  compliantPct: number | null;
  /** Devices whose capability status is `verified` (protection-test truth). */
  verifiedProtection: number;
  activeFocusSessions: number;
}

export interface FleetRingView {
  ring: number;
  total: number;
  /** Devices with an ACKED install (otaUpdated flips only on device evidence). */
  updated: number;
  pct: number;
  kind: "done" | "active" | "pending";
}

export interface FleetBridgeView {
  channel: "jamf" | "workspace_one" | "agent";
  /** Devices whose PERSISTED mdm_provider routes to this channel. */
  deviceCount: number;
  /** Live credentials present? null for the in-app agent channel (n/a). */
  configured: boolean | null;
  /** Latest device_commands row on this channel — the real sync evidence. */
  lastCommandState: string | null;
  lastCommandAt: string | null;
}

export interface FleetCommandView {
  id: string;
  command: string;
  channel: "jamf" | "workspace_one" | "agent";
  /** DeviceCommandState verbatim (full lifecycle vocabulary, never collapsed). */
  state: string;
  detail: string;
  createdAt: string;
  sentAt: string | null;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  completedAt: string | null;
}

export interface FleetReleaseView {
  id: string;
  /** FocusReleaseCommandState verbatim. */
  state: string;
  requestedRole: string;
  detail: string;
  requestedAt: string;
  deliveredAt: string | null;
  acknowledgedAt: string | null;
  verifiedAt: string | null;
  completedAt: string | null;
}

export interface FleetSessionView {
  id: string;
  state: "active" | "settled";
  sessionType: string;
  verifiedCapability: string | null;
  startedAt: string;
  localDeadline: string;
}

export interface FleetPolicyIdentity {
  scope: string;
  version: number;
  checksum: string;
  appliedVersion: number | null;
  appliedChecksum: string | null;
  /** applied ≠ current (only judged when the device has reported an applied identity). */
  drift: boolean;
}

export interface FleetDeviceView {
  id: string;
  name: string;
  serial: string;
  /** Real learner_device_links active link (opaque learner id). */
  learnerId: string | null;
  /** Legacy display string (pre-Focus rows) — fallback only, never an id. */
  assignedToLegacy: string;
  platform: string; // aivoos | android | ios
  deviceClass: string; // aivo_pad | phone | tablet
  managementMode: string; // DeviceManagementMode
  mdmProvider: "none" | "jamf" | "workspace_one";
  status: string; // compliant | offline | drift | locked | wiped (raw key)
  lastSeenAt: string;
  lastHeartbeatAt: string | null;
  quarantined: boolean;
  revokedAt: string | null;
  capability: string; // FocusCapability
  capabilityStatus: string; // FocusCapabilityStatus
  needsAttentionReason: string | null;
  entitlementSource: string;
  session: FleetSessionView | null;
  policy: FleetPolicyIdentity | null;
  lastFocusTestAt: string | null;
  lastFocusTestPassed: boolean | null;
  appVersion: string;
  appBuild: string;
  osVersion: string;
  aivoosVersion: string | null;
  securityPatch: string | null;
  otaRing: number;
  otaUpdated: boolean;
  commands: FleetCommandView[];
  releases: FleetReleaseView[];
}

export interface DeviceFleetView {
  counts: FleetCounts;
  rings: FleetRingView[];
  bridges: FleetBridgeView[];
  devices: FleetDeviceView[];
  driftCount: number;
}

// ---------------------------------------------------------------------------
// Focus block of the district PolicyConfig (server: FocusPolicySchema)
// ---------------------------------------------------------------------------

export interface FocusPolicyBlock {
  enabled: boolean;
  protectedSessionTypes: string[];
  internalGuardRequired: boolean;
  requiredCapability: string;
  reducedProtectionAllowed: "never" | "ask" | "allow";
  screenPinningAllowed: boolean;
  iosShieldsRequired: boolean;
  guidedAccess: "off" | "recommended" | "required";
  maxSessionMinutes: number;
  breakAllowance: { count: number; minutes: number };
  releaseRoles: string[];
  offlinePolicyLifetimeHours: number;
  minAppVersion: string;
  minAivoosVersion: string;
  accessibilityAllowances: string[];
  schedule: { days: number[]; start: string; end: string }[];
  notificationBehavior: "silence_all" | "allow_priority" | "unchanged";
}

/** The full district policy config as the server actually returns it (the
 *  legacy DevicePolicyConfig mirror in contracts/types predates the focus
 *  block; this module owns the focus-aware shape). */
export type DevicePolicyConfigWithFocus = DevicePolicyConfig & { focus: FocusPolicyBlock };

export interface DevicePolicyViewWithFocus {
  id: string;
  scope: string;
  version: number;
  checksum: string;
  config: DevicePolicyConfigWithFocus;
  updatedAt: string;
}

// ---------------------------------------------------------------------------
// Transport (same envelope discipline as lib/api/index.ts `call`)
// ---------------------------------------------------------------------------

async function call<T>(path: string, init?: RequestInit): Promise<Result<T>> {
  try {
    const auth = authHeaders();
    const res = await fetch(
      apiUrl(path),
      init?.body
        ? { method: "POST", ...init, headers: { "content-type": "application/json", ...auth, ...init?.headers } }
        : { ...init, headers: { ...auth, ...init?.headers } },
    );
    const json = (await res.json()) as Result<T>;
    if (json && (json.status === "success" || json.status === "error")) return json;
    return { status: "error", error: { code: "BAD_ENVELOPE", message: "Unexpected response", ref: "AIVO-ENV" } };
  } catch {
    return { status: "error", error: { code: "NETWORK", message: "Network error", ref: "AIVO-NET" } };
  }
}

/** Truthful district fleet: devices + Focus columns + honest bridge evidence. */
export const getFocusFleet = () => call<DeviceFleetView>(`/api/devices`);

/** District policy scopes INCLUDING the focus block (same endpoint as
 *  api.getDevicePolicies; this module owns the focus-aware typing). */
export const getDevicePoliciesWithFocus = () => call<DevicePolicyViewWithFocus[]>(`/api/devices/policies`);

/** Save a policy scope's config (server bumps version + checksum; audited). */
export const updateDevicePolicyWithFocus = (scope: string, config: DevicePolicyConfigWithFocus) =>
  call<DevicePolicyViewWithFocus>(`/api/devices/policies`, { method: "PUT", body: JSON.stringify({ scope, config }) });
