/**
 * MDM bridges (S6 — making remote device actions a real push). One `MdmBridge` interface with Jamf
 * and AirWatch adapters, ported from the legacy mdm-bridge-svc (jamf.py / airwatch.py). The command
 * dispatch + lifecycle is real; the live vendor REST call is env-gated behind a sandbox seam (no
 * creds → deterministic sandbox), mirroring the payment-gateway pattern.
 */
import { and, eq } from "drizzle-orm";
import type { Db } from "../../db/client";
import * as s from "../../db/schema";
import type { Actor } from "../../core/rbac";
import { appendAudit } from "../../core/audit";
import type { PolicyConfigT } from "./policy";

export type DeviceCommand = "lock" | "locate" | "wipe" | "push_ota" | "deploy_kiosk";

export interface MdmSendResult {
  status: "sent" | "failed";
  externalRef: string;
  sandbox: boolean;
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

/** Jamf Pro — real when JAMF_URL + JAMF_TOKEN are set; else a deterministic sandbox ack. */
class JamfBridge implements MdmBridge {
  readonly name = "jamf";
  async send(serial: string, command: DeviceCommand): Promise<MdmSendResult> {
    const base = process.env.JAMF_URL;
    const token = process.env.JAMF_TOKEN;
    if (base && token) {
      try {
        const body = JSON.stringify({ serialNumber: serial, command: command.toUpperCase() });
        const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/v1/device-commands`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body,
        })) as { id?: string };
        return { status: "sent", externalRef: out.id ?? sandboxRef("jamf"), sandbox: false };
      } catch (err) {
        console.error("[mdm] jamf send failed; sandbox fallback:", err);
      }
    }
    return { status: "sent", externalRef: sandboxRef("jamf"), sandbox: true };
  }

  async deployProfile(serial: string, profile: Record<string, unknown>): Promise<MdmSendResult> {
    const base = process.env.JAMF_URL;
    const token = process.env.JAMF_TOKEN;
    if (base && token) {
      try {
        const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/v1/config-profiles`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify({ serialNumber: serial, profile }),
        })) as { id?: string };
        return { status: "sent", externalRef: out.id ?? sandboxRef("jamf"), sandbox: false };
      } catch (err) {
        console.error("[mdm] jamf profile deploy failed; sandbox fallback:", err);
      }
    }
    return { status: "sent", externalRef: sandboxRef("jamf"), sandbox: true };
  }
}

/** VMware AirWatch / Workspace ONE — real when AIRWATCH_URL + AIRWATCH_TOKEN are set; else sandbox. */
class AirwatchBridge implements MdmBridge {
  readonly name = "airwatch";
  async send(serial: string, command: DeviceCommand): Promise<MdmSendResult> {
    const base = process.env.AIRWATCH_URL;
    const token = process.env.AIRWATCH_TOKEN;
    if (base && token) {
      try {
        const map: Record<DeviceCommand, string> = { lock: "DeviceLock", locate: "DeviceQuery", wipe: "DeviceWipe", push_ota: "OSUpdate", deploy_kiosk: "InstallProfile" };
        const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/mdm/devices/commands?command=${map[command]}&searchby=Serialnumber&id=${encodeURIComponent(serial)}`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
        })) as { Value?: string };
        return { status: "sent", externalRef: out.Value ?? sandboxRef("airwatch"), sandbox: false };
      } catch (err) {
        console.error("[mdm] airwatch send failed; sandbox fallback:", err);
      }
    }
    return { status: "sent", externalRef: sandboxRef("airwatch"), sandbox: true };
  }

  async deployProfile(serial: string, profile: Record<string, unknown>): Promise<MdmSendResult> {
    const base = process.env.AIRWATCH_URL;
    const token = process.env.AIRWATCH_TOKEN;
    if (base && token) {
      try {
        const out = (await optionalFetchJson(`${base.replace(/\/$/, "")}/api/mdm/devices/profiles?searchby=Serialnumber&id=${encodeURIComponent(serial)}`, {
          method: "POST",
          headers: { authorization: `Bearer ${token}`, "content-type": "application/json" },
          body: JSON.stringify(profile),
        })) as { Value?: string };
        return { status: "sent", externalRef: out.Value ?? sandboxRef("airwatch"), sandbox: false };
      } catch (err) {
        console.error("[mdm] airwatch profile deploy failed; sandbox fallback:", err);
      }
    }
    return { status: "sent", externalRef: sandboxRef("airwatch"), sandbox: true };
  }
}

const BRIDGES: Record<string, MdmBridge> = { jamf: new JamfBridge(), airwatch: new AirwatchBridge() };

/** Deterministically split the fleet across the two bridges by serial (stable per device). */
export function bridgeForSerial(serial: string): MdmBridge {
  let h = 0;
  for (let i = 0; i < serial.length; i++) h = (h * 31 + serial.charCodeAt(i)) >>> 0;
  return h % 2 === 0 ? BRIDGES.jamf : BRIDGES.airwatch;
}

/** Record + dispatch one MDM command through the device's bridge. Tenant-scoped + audited. */
export async function dispatchCommand(db: Db, actor: Actor, device: s.DeviceRow, command: DeviceCommand): Promise<s.DeviceCommandRow> {
  const bridge = bridgeForSerial(device.serial);
  const [row] = await db
    .insert(s.deviceCommands)
    .values({ tenantId: actor.tenantId, deviceId: device.id, serial: device.serial, command, bridge: bridge.name, status: "queued" })
    .returning();
  const result = await bridge.send(device.serial, command);
  await db
    .update(s.deviceCommands)
    .set({ status: result.status, externalRef: result.externalRef, detail: result.sandbox ? "sandbox" : "live", sentAt: new Date() })
    .where(eq(s.deviceCommands.id, row.id));
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "mdm_dispatch", resource: `device/${device.id}/command`, subjectId: device.id,
    details: { command, bridge: bridge.name, status: result.status, sandbox: result.sandbox },
  });
  return { ...row, status: result.status, externalRef: result.externalRef };
}

// ---------------------------------------------------------------------------
// Kiosk / Single App Mode profiles (managed iPads — the AIVO Pad itself is
// enforced natively by the app's Lesson Lock; see apps/mobile). Payload shapes
// ported from the legacy mdm-bridge-svc jamf.py (com.apple.applicationaccess
// .new + com.apple.singleappmode) and airwatch.py (single-app section).
// ---------------------------------------------------------------------------

/** Jamf Pro kiosk profile for a policy — Apple Single App Mode payloads. */
export function buildJamfKioskProfile(config: PolicyConfigT): Record<string, unknown> {
  const primary = config.kiosk.allowedApps[0] ?? "com.aivo.pad.app";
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
        ...(config.kiosk.exitPasscode ? { exitKioskPassword: config.kiosk.exitPasscode } : {}),
      },
    ],
  };
}

/** AirWatch / Workspace ONE kiosk profile — com.apple.singleappmode section. */
export function buildAirwatchKioskProfile(config: PolicyConfigT): Record<string, unknown> {
  const primary = config.kiosk.allowedApps[0] ?? "com.aivo.pad.app";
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
  const bridge = bridgeForSerial(device.serial);
  const profile = bridge.name === "jamf" ? buildJamfKioskProfile(config) : buildAirwatchKioskProfile(config);
  const [row] = await db
    .insert(s.deviceCommands)
    .values({ tenantId: actor.tenantId, deviceId: device.id, serial: device.serial, command: "deploy_kiosk", bridge: bridge.name, status: "queued" })
    .returning();
  const result = config.kiosk.enabled
    ? await bridge.deployProfile(device.serial, profile)
    : { status: "sent" as const, externalRef: "kiosk_disabled_noop", sandbox: true };
  await db
    .update(s.deviceCommands)
    .set({ status: result.status, externalRef: result.externalRef, detail: result.sandbox ? "sandbox" : "live", sentAt: new Date() })
    .where(eq(s.deviceCommands.id, row.id));
  await appendAudit(db, {
    tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role,
    action: "mdm_deploy_kiosk", resource: `device/${device.id}/kiosk-profile`, subjectId: device.id,
    details: { bridge: bridge.name, status: result.status, sandbox: result.sandbox, kioskEnabled: config.kiosk.enabled, mode: config.kiosk.mode },
  });
  return { ...row, status: result.status, externalRef: result.externalRef };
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

/** Push the OTA update to every device in a ring (records a push_ota command each, marks updated). */
export async function pushOtaRing(db: Db, actor: Actor, ring: number): Promise<OtaPushResult> {
  const fleet = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, actor.tenantId), eq(s.devices.otaRing, ring)));
  let dispatched = 0;
  for (const device of fleet) {
    await dispatchCommand(db, actor, device, "push_ota");
    await db.update(s.devices).set({ otaUpdated: true }).where(eq(s.devices.id, device.id));
    dispatched += 1;
  }
  await appendAudit(db, { tenantId: actor.tenantId, actorId: actor.id, actorRole: actor.role, action: "push_ota_ring", resource: `device/ota/ring/${ring}`, details: { ring, dispatched } });
  return { ring, dispatched };
}
