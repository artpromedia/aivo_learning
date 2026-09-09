/**
 * Learner-device pairing (Phase 6, board 1d — 14 states). Codes are
 * single-use, short-TTL, stored hashed; denial responses are generic
 * (enrollment invariants reused). NOTHING links without explicit parent
 * confirmation.
 *
 * This file also carries the ONE versioned pairing wire contract (audit
 * F02/F07 repair): the redeem request/response shapes consumed by BOTH the
 * mobile client (apps/mobile/src/focus/api.ts, via the drift-locked mirror)
 * and the web route (POST /api/devices/focus/pair), with dependency-free
 * runtime validators so neither side ever trusts a type assertion.
 */
import {
  FOCUS_CAPABILITIES,
  FOCUS_CAPABILITY_STATUSES,
  DEVICE_MANAGEMENT_MODES,
  type AndroidLockTaskModeState,
  type IosFocusAuthorizationStatus,
  type GuidedAccessState,
  type FocusDevicePlatform,
} from "./capability.js";
import type { FocusCapabilityReport } from "./protocol.js";

export type DevicePairingState =
  | "code_minted"
  | "waiting"
  | "device_connected"
  | "parent_confirmed"
  | "entitlement_checked"
  | "setup_pending"
  | "setup_complete"
  | "declined"
  | "expired_code"
  | "denied"
  | "already_linked"
  | "duplicate_hardware"
  | "reassignment_pending"
  | "revoked";

export const DEVICE_PAIRING_STATES: readonly DevicePairingState[] = [
  "code_minted",
  "waiting",
  "device_connected",
  "parent_confirmed",
  "entitlement_checked",
  "setup_pending",
  "setup_complete",
  "declined",
  "expired_code",
  "denied",
  "already_linked",
  "duplicate_hardware",
  "reassignment_pending",
  "revoked",
];

export function isDevicePairingState(value: string): value is DevicePairingState {
  return (DEVICE_PAIRING_STATES as readonly string[]).includes(value);
}

/** Pairing code parameters (server-enforced). */
export const DEVICE_PAIRING_CODE = {
  ttlMinutes: 10,
  singleUse: true,
  /** Human-enterable length; QR carries the same value. */
  length: 8,
} as const;

/* ------------------------------------------------------------------ */
/* Redeem wire contract (versioned, runtime-validated on both ends)     */
/* ------------------------------------------------------------------ */

/**
 * The pairing exchange is part of Focus protocol v2 and carries the same
 * version literal as every other device envelope (protocol.ts).
 */
export const FOCUS_PAIRING_PROTOCOL_VERSION = 2 as const;

/**
 * Platforms a factory-fresh family device may claim when redeeming a code.
 * `aivoos` is deliberately absent: Aivo Pad / managed identity comes ONLY
 * from the server-controlled enrollment chain (admin-minted enrollment
 * codes → POST /api/devices/enroll), never from a BYOD pairing claim —
 * capability telemetry is not authority (audit F07).
 */
export const PAIRABLE_DEVICE_PLATFORMS = ["android", "ios"] as const;
export type PairableDevicePlatform = (typeof PAIRABLE_DEVICE_PLATFORMS)[number];

/**
 * Device → server capability TELEMETRY carried at pairing — the SAME shape
 * as the sync report (protocol.ts FocusCapabilityReport): counts only,
 * never app identities or tokens. The server persists it as a snapshot for
 * the parent confirmation card; it never derives management authority,
 * platform identity or entitlement from any of these fields.
 */
export type FocusPairCapabilityReport = FocusCapabilityReport;

/**
 * POST /api/devices/focus/pair request.
 *
 * Personal devices cannot read a hardware serial (Android 10+ restricts it;
 * iOS never exposes one), so BYOD identity rides `installationId`: an opaque
 * UUID the app mints once and keeps in secure storage. Reset semantics: a
 * reinstall that loses secure storage (Android uninstall; iOS keychain
 * usually survives) mints a NEW installationId, which pairs as a NEW device
 * row — the old row stays visible to the parent for explicit removal. The
 * server-issued deviceId remains the authoritative identity everywhere.
 *
 * There is deliberately NO managementMode/serial field: the retired v1
 * shape let the client persist its own authority claim (audit F07).
 */
export interface FocusPairRequest {
  protocolVersion: typeof FOCUS_PAIRING_PROTOCOL_VERSION;
  /** The parent-minted single-use code (the credential for a fresh device). */
  code: string;
  installationId: string;
  platform: PairableDevicePlatform;
  /** Optional display model ("Pixel Tablet"); server-bounded, cosmetic only. */
  model?: string;
  capabilityReport?: FocusPairCapabilityReport | null;
  /**
   * Re-attach path: an ALREADY-ENROLLED device (Pad or previously paired
   * BYOD) redeems with its own bearer credentials plus this id. Its stored
   * identity/managementMode/credentials are preserved — never re-derived
   * from this request.
   */
  deviceId?: string;
}

/**
 * POST /api/devices/focus/pair response. `deviceToken` is the raw device
 * bearer credential, returned exactly once for a NEWLY minted identity (or
 * a retry-rotation of one) and stored hashed server-side; it is null when
 * an already-enrolled device re-attached with its existing credentials
 * (which are preserved, not rotated). The mobile client stores it under its
 * existing `aivo.device.enrollToken` secure key — `deviceToken` is the wire
 * name, `enrollToken` the on-device storage name; they are the same value.
 */
export interface FocusPairResponse {
  pairingId: string;
  deviceId: string;
  deviceToken: string | null;
  state: "device_connected";
  /**
   * First name only (never the full name) of the learner the code was
   * minted for, so the learner device can render the "is this X's device?"
   * confirmation. The single-use short-TTL code is the authorization to
   * see it. Null when the learner record cannot be read.
   */
  learnerFirstName: string | null;
}

export type FocusPairParseResult<T> = { ok: true; value: T } | { ok: false; error: string };

const isRecord = (v: unknown): v is Record<string, unknown> =>
  typeof v === "object" && v !== null && !Array.isArray(v);

const isBoundedString = (v: unknown, max: number, min = 1): v is string =>
  typeof v === "string" && v.length >= min && v.length <= max;

const oneOf = <T extends string>(v: unknown, values: readonly T[]): v is T =>
  typeof v === "string" && (values as readonly string[]).includes(v);

const isCount = (v: unknown): v is number =>
  typeof v === "number" && Number.isInteger(v) && v >= 0;

const ANDROID_LOCK_TASK_STATES: readonly AndroidLockTaskModeState[] = [
  "LOCK_TASK_MODE_NONE",
  "LOCK_TASK_MODE_PINNED",
  "LOCK_TASK_MODE_LOCKED",
];
const IOS_AUTHORIZATION_STATUSES: readonly IosFocusAuthorizationStatus[] = [
  "notDetermined",
  "approved_child",
  "approved_individual",
  "denied",
  "restricted",
];
const GUIDED_ACCESS_STATES: readonly GuidedAccessState[] = [
  "not_configured",
  "configured",
  "active",
  "ended",
];
const DEVICE_PLATFORMS: readonly FocusDevicePlatform[] = ["aivoos", "android", "ios"];

/**
 * Validate one capability TELEMETRY report. Strict: both ends ship from
 * this contract, and the envelope's protocolVersion gates evolution — an
 * out-of-vocabulary value is a defect, not a compatibility case.
 */
export function parseFocusPairCapabilityReport(
  value: unknown,
): FocusPairParseResult<FocusPairCapabilityReport> {
  if (!isRecord(value)) return { ok: false, error: "capabilityReport: not an object" };
  if (!oneOf(value.platform, DEVICE_PLATFORMS))
    return { ok: false, error: "capabilityReport.platform: unknown value" };
  if (!oneOf(value.managementMode, DEVICE_MANAGEMENT_MODES))
    return { ok: false, error: "capabilityReport.managementMode: unknown value" };
  if (!oneOf(value.capability, FOCUS_CAPABILITIES))
    return { ok: false, error: "capabilityReport.capability: unknown value" };
  if (!oneOf(value.capabilityStatus, FOCUS_CAPABILITY_STATUSES))
    return { ok: false, error: "capabilityReport.capabilityStatus: unknown value" };
  if (typeof value.isDeviceOwner !== "boolean")
    return { ok: false, error: "capabilityReport.isDeviceOwner: not a boolean" };
  if (value.lockTaskModeState !== null && !oneOf(value.lockTaskModeState, ANDROID_LOCK_TASK_STATES))
    return { ok: false, error: "capabilityReport.lockTaskModeState: unknown value" };
  if (value.iosAuthorization !== null && !oneOf(value.iosAuthorization, IOS_AUTHORIZATION_STATUSES))
    return { ok: false, error: "capabilityReport.iosAuthorization: unknown value" };
  if (value.guidedAccess !== null && !oneOf(value.guidedAccess, GUIDED_ACCESS_STATES))
    return { ok: false, error: "capabilityReport.guidedAccess: unknown value" };
  let iosSelection: FocusPairCapabilityReport["iosSelection"] = null;
  if (value.iosSelection !== null) {
    if (!isRecord(value.iosSelection))
      return { ok: false, error: "capabilityReport.iosSelection: not an object or null" };
    const sel = value.iosSelection;
    if (!isCount(sel.apps) || !isCount(sel.categories) || !isCount(sel.domains))
      return { ok: false, error: "capabilityReport.iosSelection: counts must be non-negative integers" };
    iosSelection = { apps: sel.apps, categories: sel.categories, domains: sel.domains };
  }
  if (!isBoundedString(value.appVersion, 32, 0))
    return { ok: false, error: "capabilityReport.appVersion: not a string ≤32" };
  if (!isBoundedString(value.appBuild, 32, 0))
    return { ok: false, error: "capabilityReport.appBuild: not a string ≤32" };
  if (!isBoundedString(value.osVersion, 64, 0))
    return { ok: false, error: "capabilityReport.osVersion: not a string ≤64" };
  if (value.aivoosVersion !== null && !isBoundedString(value.aivoosVersion, 64))
    return { ok: false, error: "capabilityReport.aivoosVersion: not a string ≤64 or null" };
  if (value.securityPatch !== null && !isBoundedString(value.securityPatch, 32))
    return { ok: false, error: "capabilityReport.securityPatch: not a string ≤32 or null" };
  if (value.lastFocusTestAt !== null && !isBoundedString(value.lastFocusTestAt, 40))
    return { ok: false, error: "capabilityReport.lastFocusTestAt: not a string ≤40 or null" };
  if (value.lastFocusTestPassed !== null && typeof value.lastFocusTestPassed !== "boolean")
    return { ok: false, error: "capabilityReport.lastFocusTestPassed: not a boolean or null" };
  return {
    ok: true,
    value: {
      platform: value.platform,
      managementMode: value.managementMode,
      capability: value.capability,
      capabilityStatus: value.capabilityStatus,
      isDeviceOwner: value.isDeviceOwner,
      lockTaskModeState: value.lockTaskModeState ?? null,
      iosAuthorization: value.iosAuthorization ?? null,
      guidedAccess: value.guidedAccess ?? null,
      iosSelection,
      appVersion: value.appVersion,
      appBuild: value.appBuild,
      osVersion: value.osVersion,
      aivoosVersion: value.aivoosVersion ?? null,
      securityPatch: value.securityPatch ?? null,
      lastFocusTestAt: value.lastFocusTestAt ?? null,
      lastFocusTestPassed: value.lastFocusTestPassed ?? null,
    },
  };
}

/**
 * Validate a pairing redeem request (server edge). Unknown keys are ignored
 * (additive forward-compat) and never copied — a legacy or hostile
 * `managementMode`/`serial` field simply does not exist to the server.
 */
export function parseFocusPairRequest(value: unknown): FocusPairParseResult<FocusPairRequest> {
  if (!isRecord(value)) return { ok: false, error: "body: not an object" };
  if (value.protocolVersion !== FOCUS_PAIRING_PROTOCOL_VERSION)
    return { ok: false, error: "protocolVersion: expected 2" };
  if (!isBoundedString(value.code, 24, 6)) return { ok: false, error: "code: not a string of 6–24" };
  if (!isBoundedString(value.installationId, 64, 8))
    return { ok: false, error: "installationId: not a string of 8–64" };
  if (!oneOf(value.platform, PAIRABLE_DEVICE_PLATFORMS))
    return { ok: false, error: "platform: must be android or ios" };
  let model: string | undefined;
  if (value.model !== undefined && value.model !== null) {
    if (!isBoundedString(value.model, 80)) return { ok: false, error: "model: not a string ≤80" };
    model = value.model;
  }
  let capabilityReport: FocusPairCapabilityReport | null = null;
  if (value.capabilityReport !== undefined && value.capabilityReport !== null) {
    const parsed = parseFocusPairCapabilityReport(value.capabilityReport);
    if (!parsed.ok) return parsed;
    capabilityReport = parsed.value;
  }
  let deviceId: string | undefined;
  if (value.deviceId !== undefined && value.deviceId !== null) {
    if (!isBoundedString(value.deviceId, 64)) return { ok: false, error: "deviceId: not a string ≤64" };
    deviceId = value.deviceId;
  }
  return {
    ok: true,
    value: {
      protocolVersion: FOCUS_PAIRING_PROTOCOL_VERSION,
      code: value.code,
      installationId: value.installationId,
      platform: value.platform,
      ...(model !== undefined ? { model } : {}),
      capabilityReport,
      ...(deviceId !== undefined ? { deviceId } : {}),
    },
  };
}

/** Validate a pairing redeem response (device edge — never trust `as`). */
export function parseFocusPairResponse(value: unknown): FocusPairParseResult<FocusPairResponse> {
  if (!isRecord(value)) return { ok: false, error: "body: not an object" };
  if (!isBoundedString(value.pairingId, 64)) return { ok: false, error: "pairingId: not a string" };
  if (!isBoundedString(value.deviceId, 64)) return { ok: false, error: "deviceId: not a string" };
  if (value.deviceToken !== null && !isBoundedString(value.deviceToken, 256))
    return { ok: false, error: "deviceToken: not a string or null" };
  if (value.state !== "device_connected")
    return { ok: false, error: "state: expected device_connected" };
  if (value.learnerFirstName !== null && !isBoundedString(value.learnerFirstName, 80))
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
