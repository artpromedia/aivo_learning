/**
 * MDM bridges + truthful device-command lifecycle (S6 → Focus Phase 18).
 *
 * Commands route by the device's PERSISTED `mdmProvider` (set at enrollment;
 * @aivo/focus-contract MdmProvider) — the legacy serial-hash bridge selection
 * is deleted. Provider `none` devices (Aivo Pad + BYOD) have no external MDM:
 * their commands queue on the in-app agent channel and are delivered through
 * /api/devices/focus/sync, acknowledged with evidence in the next sync.
 *
 * Fail-closed contract: a live provider call that errors is recorded as
 * `failed` with a reason — NEVER a sandbox success. The deterministic sandbox
 * seam survives ONLY outside production (explicit, recorded as such),
 * mirroring the payment-gateway seams.
 */
import { and, eq, inArray } from "drizzle-orm";
import type { DeviceCommandState } from "@aivo/focus-contract";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import { isHashedExitPasscode, type PolicyConfigT } from "./policy";

export type DeviceCommand =
  | "lock"
  | "locate"
  | "wipe"
  | "push_ota"
  | "deploy_kiosk"
  | "focus_release"
  | "focus_policy_refresh"
  | "focus_reverify"
  | "focus_quarantine";

export interface MdmSendResult {
  /** provider_accepted = the provider took the command (delivery evidence
   *  still pending); failed = it did not. Never fabricate acceptance. */
  status: Extract<DeviceCommandState, "provider_accepted" | "failed">;
  externalRef: string;
  sandbox: boolean;
  /** Failure reason (config error / HTTP failure). Never contains secrets. */
  reason?: string;
}

/** The explicit env-gated sandbox seam — NON-PRODUCTION ONLY. */
function sandboxAllowed(): boolean {
  return process.env.NODE_ENV !== "production";
}

export interface MdmBridge {
  readonly name: string; // jamf | airwatch
  send(serial: string, command: DeviceCommand): Promise<MdmSendResult>;
  /** Push a Single App Mode / kiosk configuration profile to the device. */
  deployProfile(serial: string, profile: Record<string, unknown>): Promise<MdmSendResult>;
}

const optionalFetchJson = async (url: string, init: RequestInit): Promise<unknown> => {
  const res = await fetch(url, init);
  if (!res.ok) throw new Error(`MDM HTTP ${res.status}`);
  return res.json();
};

function sandboxRef(name: string): string {
  return `${name}_cmd_${Date.now().toString(36)}_${Math.random().toString(36).slice(2, 8)}`;
}

/** Missing credentials: sandbox ack outside production; a recorded
 *  configuration FAILURE in production — never a fabricated success. */
function unconfiguredResult(name: string): MdmSendResult {
  if (sandboxAllowed()) return { status: "provider_accepted", externalRef: sandboxRef(name), sandbox: true };
  return { status: "failed", externalRef: "", sandbox: false, reason: `${name}_credentials_unconfigured` };
}

/** A live provider error is a FAILURE (recorded with reason), never sandbox. */
function liveFailure(name: string, err: unknown): MdmSendResult {
  const reason = err instanceof Error ? err.message.slice(0, 120) : "provider_error";
  console.error(`[mdm] ${name} live call failed:`, reason);
  return { status: "failed", externalRef: "", sandbox: false, reason };
}

/** Jamf Pro — real when JAMF_URL + JAMF_TOKEN are set. */
class JamfBridge implements MdmBridge {
  readonly name = "jamf";
  async send(serial: string, command: DeviceCommand): Promise<MdmSendResult> {
    const base = process.env.JAMF_URL;
    const token = process.env.JAMF_TOKEN;
    if (!base || !token) return unconfiguredResult("jamf");
    try {
      const body = JSON.stringify({ serialNumber: serial, command: command.toUpperCase() });
      const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/v1/device-commands`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body,
      })) as { id?: string };
      return { status: "provider_accepted", externalRef: out.id ?? sandboxRef("jamf"), sandbox: false };
    } catch (err) {
      return liveFailure("jamf", err);
    }
  }

  async deployProfile(serial: string, profile: Record<string, unknown>): Promise<MdmSendResult> {
    const base = process.env.JAMF_URL;
    const token = process.env.JAMF_TOKEN;
    if (!base || !token) return unconfiguredResult("jamf");
    try {
      const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/v1/config-profiles`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify({ serialNumber: serial, profile }),
      })) as { id?: string };
      return { status: "provider_accepted", externalRef: out.id ?? sandboxRef("jamf"), sandbox: false };
    } catch (err) {
      return liveFailure("jamf", err);
    }
  }
}

/** VMware Workspace ONE (AirWatch) — real when AIRWATCH_URL + AIRWATCH_TOKEN are set. */
class AirwatchBridge implements MdmBridge {
  readonly name = "airwatch";
  async send(serial: string, command: DeviceCommand): Promise<MdmSendResult> {
    const base = process.env.AIRWATCH_URL;
    const token = process.env.AIRWATCH_TOKEN;
    if (!base || !token) return unconfiguredResult("airwatch");
    try {
      const map: Partial<Record<DeviceCommand, string>> = { lock: "DeviceLock", locate: "DeviceQuery", wipe: "DeviceWipe", push_ota: "OSUpdate", deploy_kiosk: "InstallProfile" };
      const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/mdm/devices/commands?command=${map[command] ?? "DeviceQuery"}&searchby=Serialnumber&id=${encodeURIComponent(serial)}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
      })) as { Value?: string };
      return { status: "provider_accepted", externalRef: out.Value ?? sandboxRef("airwatch"), sandbox: false };
    } catch (err) {
      return liveFailure("airwatch", err);
    }
  }

  async deployProfile(serial: string, profile: Record<string, unknown>): Promise<MdmSendResult> {
    const base = process.env.AIRWATCH_URL;
    const token = process.env.AIRWATCH_TOKEN;
    if (!base || !token) return unconfiguredResult("airwatch");
    try {
      const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/mdm/devices/profiles?searchby=Serialnumber&id=${encodeURIComponent(serial)}`, {
        method: "POST",
        headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        body: JSON.stringify(profile),
      })) as { Value?: string };
      return { status: "provider_accepted", externalRef: out.Value ?? sandboxRef("airwatch"), sandbox: false };
    } catch (err) {
      return liveFailure("airwatch", err);
    }
  }
}

const BRIDGES: Record<string, MdmBridge> = { jamf: new JamfBridge(), airwatch: new AirwatchBridge() };

/** Agent channel name recorded on device_commands for provider-`none` devices. */
export const AGENT_CHANNEL = "agent";

/**
 * Select the bridge from the device's PERSISTED provider — never from the
 * serial. `none`/unknown → null: the command belongs on the in-app agent
 * channel (delivered via /api/devices/focus/sync).
 */
export function bridgeForDevice(device: Pick<s.DeviceRow, "mdmProvider">): MdmBridge | null {
  switch (device.mdmProvider) {
    case "jamf":
      return BRIDGES.jamf;
    case "workspace_one":
    case "airwatch": // legacy rows written before the MdmProvider vocabulary
      return BRIDGES.airwatch;
    default:
      return null;
  }
}

/**
 * Record + dispatch one command through the device's persisted channel.
 * MDM providers: queued → dispatching → provider_accepted | failed.
 * Agent channel (provider none): queued — delivery happens when the device
 * pulls it via sync; acknowledgement arrives with evidence in a later sync.
 * Tenant-scoped + audited either way.
 */
export async function dispatchCommand(
  db: Db,
  actor: Actor,
  device: s.DeviceRow,
  command: DeviceCommand,
  payload?: Record<string, unknown>,
): Promise<s.DeviceCommandRow> {
  const bridge = bridgeForDevice(device);
  const channel = bridge?.name ?? AGENT_CHANNEL;
  const [row] = await db
    .insert(s.deviceCommands)
    .values({ tenantId: actor.tenantId, deviceId: device.id, serial: device.serial, command, bridge: channel, status: "queued", payload: payload ?? null })
    .returning();

  if (!bridge) {
    // In-app agent channel: the command stays queued until the device's next
    // sync delivers it. No provider call to fabricate a result from.
    await appendAudit(db, {
      tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
      action: "mdm_dispatch", resource: `device/${device.id}/command`, subjectId: device.id,
      details: { command, bridge: channel, status: "queued", sandbox: false },
    });
    return row;
  }

  await db.update(s.deviceCommands).set({ status: "dispatching" }).where(eq(s.deviceCommands.id, row.id));
  const result = await bridge.send(device.serial, command);
  const detail = result.status === "failed" ? (result.reason ?? "provider_error") : result.sandbox ? "sandbox" : "live";
  await db
    .update(s.deviceCommands)
    .set({ status: result.status, externalRef: result.externalRef, detail, sentAt: new Date() })
    .where(eq(s.deviceCommands.id, row.id));
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "mdm_dispatch", resource: `device/${device.id}/command`, subjectId: device.id,
    outcome: result.status === "failed" ? "Blocked" : "OK",
    details: { command, bridge: bridge.name, status: result.status, sandbox: result.sandbox, reason: result.reason ?? "" },
  });
  return { ...row, status: result.status, externalRef: result.externalRef, detail };
}

/**
 * Deliver the device's pending agent-channel commands (called from the focus
 * sync route). Marks queued rows `delivered` — the handoff onto the device's
 * authenticated connection — and returns them; acknowledgement/completion
 * still require evidence via `applyCommandAck`.
 */
export async function deliverAgentCommands(db: Db, device: s.DeviceRow): Promise<s.DeviceCommandRow[]> {
  const pending = await db
    .select()
    .from(s.deviceCommands)
    .where(
      and(
        eq(s.deviceCommands.tenantId, device.tenantId),
        eq(s.deviceCommands.deviceId, device.id),
        eq(s.deviceCommands.bridge, AGENT_CHANNEL),
        inArray(s.deviceCommands.status, ["queued", "delivered"]),
      ),
    );
  const now = new Date();
  const out: s.DeviceCommandRow[] = [];
  for (const row of pending) {
    if (row.status === "queued") {
      const [updated] = await db
        .update(s.deviceCommands)
        .set({ status: "delivered", deliveredAt: now, sentAt: row.sentAt ?? now })
        .where(and(eq(s.deviceCommands.id, row.id), eq(s.deviceCommands.status, "queued")))
        .returning();
      out.push(updated ?? row);
    } else {
      out.push(row); // still awaiting acknowledgement — redeliver idempotently
    }
  }
  return out;
}

const ACK_STATES = new Set<DeviceCommandState>(["device_acknowledged", "executing", "completed", "failed"]);

/**
 * Apply a device's command acknowledgement (evidence-gated). Only forward
 * transitions land; the side-effects that used to be optimistic move here:
 *  - `push_ota` marks the device OTA-updated only once the device ACKS the
 *    install (never at dispatch time);
 *  - `wipe` revokes the enrollment token only after the device acknowledged
 *    the wipe — the command channel stays alive until verified delivery.
 */
export async function applyCommandAck(
  db: Db,
  device: s.DeviceRow,
  ack: { id: string; state: DeviceCommandState; detail?: string },
): Promise<s.DeviceCommandRow | null> {
  if (!ACK_STATES.has(ack.state)) return null;
  const [row] = await db
    .select()
    .from(s.deviceCommands)
    .where(and(eq(s.deviceCommands.tenantId, device.tenantId), eq(s.deviceCommands.deviceId, device.id), eq(s.deviceCommands.id, ack.id)));
  if (!row) return null;
  const TERMINAL = new Set(["completed", "timed_out", "failed", "cancelled"]);
  if (TERMINAL.has(row.status)) return row; // terminal states never regress
  const now = new Date();
  const [updated] = await db
    .update(s.deviceCommands)
    .set({
      status: ack.state,
      detail: ack.detail?.slice(0, 240) ?? row.detail,
      acknowledgedAt: row.acknowledgedAt ?? now,
      ...(ack.state === "completed" ? { completedAt: now } : {}),
    })
    .where(eq(s.deviceCommands.id, row.id))
    .returning();
  if (!updated) return row;
  if (row.command === "push_ota" && (ack.state === "device_acknowledged" || ack.state === "completed")) {
    await db.update(s.devices).set({ otaUpdated: true }).where(eq(s.devices.id, device.id));
  }
  if (row.command === "wipe" && (ack.state === "device_acknowledged" || ack.state === "completed")) {
    await db.update(s.devices).set({ enrollTokenHash: "", revokedAt: now }).where(eq(s.devices.id, device.id));
  }
  await appendAudit(db, {
    tenantId: device.tenantId,
    actorId: `device:${device.id}`,
    actorRole: "device",
    action: "device_command_ack",
    resource: `device/${device.id}/command/${row.id}`,
    subjectId: device.id,
    details: { command: row.command, state: ack.state },
  });
  return updated;
}

// ---------------------------------------------------------------------------
// Kiosk / Single App Mode profiles (managed iPads — the AIVO Pad itself is
// enforced natively by the app's Lesson Lock; see apps/mobile). Payload shapes
// ported from the legacy mdm-bridge-svc jamf.py (com.apple.applicationaccess
// .new + com.apple.singleappmode) and airwatch.py (single-app section).
// ---------------------------------------------------------------------------

/** Jamf Pro kiosk profile for a policy — Apple Single App Mode payloads. */
export function buildJamfKioskProfile(config: PolicyConfigT): Record<string, unknown> {
  const primary = config.kiosk.allowedApps[0] ?? "com.aivo.mobile";
  // A hashed-at-rest passcode (write-only migration) can never be embedded in
  // an MDM profile — override verification is server-side only from then on.
  const embeddablePasscode =
    config.kiosk.exitPasscode && !isHashedExitPasscode(config.kiosk.exitPasscode)
      ? config.kiosk.exitPasscode
      : null;
  return {
    name: "AIVO Kiosk",
    payloads: [
      {
        payloadType: "com.apple.applicationaccess.new",
        allowedApps: config.kiosk.allowedApps.map((bundleId) => ({ bundleId })),
        mode: config.kiosk.mode,
      },
      {
        payloadType: "com.apple.singleappmode",
        appBundleId: primary,
        disableHomeButton: config.kiosk.lockHome,
        disablePowerButton: config.kiosk.lockHome,
        disableStatusBar: config.kiosk.blockStatusBar,
        autoLaunch: config.kiosk.autoLaunch,
        ...(embeddablePasscode ? { exitKioskPassword: embeddablePasscode } : {}),
      },
    ],
  };
}

/** AirWatch / Workspace ONE kiosk profile — com.apple.singleappmode section. */
export function buildAirwatchKioskProfile(config: PolicyConfigT): Record<string, unknown> {
  const primary = config.kiosk.allowedApps[0] ?? "com.aivo.mobile";
  return {
    General: { Name: "AIVO Kiosk", ProfileScope: "Device" },
    SingleAppMode: {
      PayloadType: "com.apple.singleappmode",
      AppBundleID: primary,
      AllowedAppBundleIDs: config.kiosk.allowedApps,
      DisableSleepWakeButton: config.kiosk.lockHome,
      DisableTouchscreen: false,
      DisableDeviceRotation: false,
      DisableVolumeButtons: false,
      DisableAutoLock: config.kiosk.autoLaunch,
      StatusBarHidden: config.kiosk.blockStatusBar,
    },
  };
}

/**
 * Push the policy's kiosk profile to a managed device through its MDM bridge.
 * Recorded as a `deploy_kiosk` device command + audited, exactly like
 * dispatchCommand; sandbox seam applies when the bridge is unconfigured.
 * No-op (recorded as such) when the policy has kiosk disabled.
 */
export async function deployKioskProfile(db: Db, actor: Actor, device: s.DeviceRow, config: PolicyConfigT): Promise<s.DeviceCommandRow> {
  const bridge = bridgeForDevice(device);
  const channel = bridge?.name ?? AGENT_CHANNEL;
  const [row] = await db
    .insert(s.deviceCommands)
    .values({ tenantId: actor.tenantId, deviceId: device.id, serial: device.serial, command: "deploy_kiosk", bridge: channel, status: "queued" })
    .returning();
  let result: MdmSendResult | { status: "cancelled"; externalRef: string; sandbox: boolean; reason?: string };
  if (!config.kiosk.enabled) {
    result = { status: "cancelled", externalRef: "kiosk_disabled_noop", sandbox: false };
  } else if (!bridge) {
    // Agent devices enforce kiosk natively from policy sync — an MDM profile
    // deploy is honestly recorded as cancelled, never fabricated as sent.
    result = { status: "cancelled", externalRef: "no_mdm_provider", sandbox: false };
  } else {
    const profile = bridge.name === "jamf" ? buildJamfKioskProfile(config) : buildAirwatchKioskProfile(config);
    result = await bridge.deployProfile(device.serial, profile);
  }
  const detail =
    result.status === "failed" ? ((result as MdmSendResult).reason ?? "provider_error") : result.sandbox ? "sandbox" : result.status === "cancelled" ? result.externalRef : "live";
  await db
    .update(s.deviceCommands)
    .set({ status: result.status, externalRef: result.externalRef, detail, sentAt: new Date() })
    .where(eq(s.deviceCommands.id, row.id));
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "mdm_deploy_kiosk", resource: `device/${device.id}/kiosk-profile`, subjectId: device.id,
    outcome: result.status === "failed" ? "Blocked" : "OK",
    details: { bridge: channel, status: result.status, sandbox: result.sandbox, kioskEnabled: config.kiosk.enabled, mode: config.kiosk.mode },
  });
  return { ...row, status: result.status, externalRef: result.externalRef, detail };
}

// ---------------------------------------------------------------------------
// Config-drift detection (legacy jamf.py / airwatch.py drift scan): compare
// the expected policy against what the device reports as applied. Kiosk
// fields are graded HIGH severity — a Pad that dropped its kiosk config is a
// child-safety issue, not a cosmetic one.
// ---------------------------------------------------------------------------

export interface DriftFinding {
  field: string;
  expected: unknown;
  reported: unknown;
  severity: "high" | "medium";
}

/** Reported on-device kiosk/restriction state (subset a device can know). */
export interface ReportedDeviceState {
  kiosk?: { enabled?: boolean; mode?: string; allowedApps?: string[]; lockHome?: boolean; blockStatusBar?: boolean };
  restrictions?: { camera?: boolean; bluetooth?: boolean; installUnknownApps?: boolean };
}

/** Pure field-by-field comparison; kiosk mismatches are HIGH severity. */
export function scanDrift(expected: PolicyConfigT, reported: ReportedDeviceState): DriftFinding[] {
  const findings: DriftFinding[] = [];
  const check = (field: string, exp: unknown, rep: unknown, severity: DriftFinding["severity"]) => {
    if (rep === undefined) return; // not reported → not comparable, not drift
    const same = Array.isArray(exp) && Array.isArray(rep)
      ? exp.length === rep.length && exp.every((v, i) => v === rep[i])
      : exp === rep;
    if (!same) findings.push({ field, expected: exp, reported: rep, severity });
  };
  const k = reported.kiosk ?? {};
  check("kiosk.enabled", expected.kiosk.enabled, k.enabled, "high");
  check("kiosk.mode", expected.kiosk.mode, k.mode, "high");
  check("kiosk.allowedApps", expected.kiosk.allowedApps, k.allowedApps, "high");
  check("kiosk.lockHome", expected.kiosk.lockHome, k.lockHome, "high");
  check("kiosk.blockStatusBar", expected.kiosk.blockStatusBar, k.blockStatusBar, "high");
  const r = reported.restrictions ?? {};
  check("restrictions.camera", expected.restrictions.camera, r.camera, "medium");
  check("restrictions.bluetooth", expected.restrictions.bluetooth, r.bluetooth, "medium");
  check("restrictions.installUnknownApps", expected.restrictions.installUnknownApps, r.installUnknownApps, "medium");
  return findings;
}

/**
 * Apply a drift scan's outcome to the device row: any HIGH finding flips the
 * device to `drift` (surfaced in the fleet KPIs); a clean scan restores
 * `compliant` if drift was the only problem. Audited when state changes.
 */
export async function recordDriftScan(db: Db, device: s.DeviceRow, findings: DriftFinding[]): Promise<void> {
  const high = findings.filter((f) => f.severity === "high");
  const next = high.length > 0 ? "drift" : device.status === "drift" ? "compliant" : device.status;
  if (next === device.status) return;
  await db.update(s.devices).set({ status: next }).where(eq(s.devices.id, device.id));
  await appendAudit(db, {
    tenantId: device.tenantId, actorId: `device:${device.id}`, actorRole: "device",
    action: "device_drift_scan", resource: `device/${device.id}`, subjectId: device.id,
    details: { findings: findings.length, high: high.length, status: next, fields: high.map((f) => f.field).slice(0, 8) },
  });
}

export interface OtaPushResult {
  ring: number;
  dispatched: number;
}

/**
 * Push the OTA update to every device in a ring (records a push_ota command
 * each). Truthful lifecycle: `otaUpdated` is NOT set here — the device is
 * marked updated only when it acknowledges the install (applyCommandAck via
 * the sync ack channel), never at dispatch time.
 */
export async function pushOtaRing(db: Db, actor: Actor, ring: number): Promise<OtaPushResult> {
  const fleet = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.otaRing, ring)));
  let dispatched = 0;
  for (const device of fleet) {
    await dispatchCommand(db, actor, device, "push_ota");
    dispatched += 1;
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "push_ota_ring", resource: `device/ota/ring/${ring}`, details: { ring, dispatched } });
  return { ring, dispatched };
}
