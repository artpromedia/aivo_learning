/**
 * Device MDM real push (S6): remote actions and OTA pushes are now recorded + dispatched through the
 * device's Jamf/AirWatch bridge (sandbox-seamed), not just a status flip. Tenant-scoped + audited.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { remoteAction } from "../services/devices/service";
import {
  bridgeForSerial, dispatchCommand, pushOtaRing,
  buildJamfKioskProfile, buildAirwatchKioskProfile, deployKioskProfile, recordDriftScan,
} from "../services/devices/mdm";
import { PolicyConfig } from "../services/devices/policy";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("MDM bridges", () => {
  it("splits the fleet deterministically across Jamf + AirWatch", () => {
    const a = bridgeForSerial("AIVO-0x39c4").name;
    expect(["jamf", "airwatch"]).toContain(a);
    expect(bridgeForSerial("AIVO-0x39c4").name).toBe(a); // stable per serial
  });

  it("dispatchCommand records the command, sends it, and audits", async () => {
    const [device] = await db.select().from(s.devices).where(eq(s.devices.tenantId, T));
    const cmd = await dispatchCommand(db, admin, device, "lock");
    expect(cmd.status).toBe("sent");
    expect(cmd.externalRef.length).toBeGreaterThan(0);
    const rows = await db.select().from(s.deviceCommands).where(and(eq(s.deviceCommands.tenantId, T), eq(s.deviceCommands.deviceId, device.id)));
    expect(rows.length).toBe(1);
    expect(rows[0].detail).toBe("sandbox"); // no creds → sandbox seam
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "mdm_dispatch")));
    expect(audit.length).toBe(1);
  });
});

describe("remoteAction now pushes", () => {
  it("a lock records a real MDM command (not just a status flip)", async () => {
    const [device] = await db.select().from(s.devices).where(eq(s.devices.tenantId, T));
    const view = await remoteAction(db, admin, device.id, "lock");
    expect(view!.statusKind).toBe("locked");
    const cmds = await db.select().from(s.deviceCommands).where(and(eq(s.deviceCommands.tenantId, T), eq(s.deviceCommands.deviceId, device.id), eq(s.deviceCommands.command, "lock")));
    expect(cmds.length).toBe(1);
    expect(cmds[0].status).toBe("sent");
  });
});

describe("kiosk profile deployment (Single App Mode)", () => {
  const policy = PolicyConfig.parse({
    kiosk: { enabled: true, allowedApps: ["com.aivo.pad.app", "com.aivo.reader"], lockHome: true, blockStatusBar: true, exitPasscode: "8642" },
  });

  it("builds the Jamf payloads (com.apple.applicationaccess.new + singleappmode)", () => {
    const profile = buildJamfKioskProfile(policy) as { payloads: Record<string, unknown>[] };
    const [access, sam] = profile.payloads;
    expect(access.payloadType).toBe("com.apple.applicationaccess.new");
    expect(access.allowedApps).toEqual([{ bundleId: "com.aivo.pad.app" }, { bundleId: "com.aivo.reader" }]);
    expect(sam.payloadType).toBe("com.apple.singleappmode");
    expect(sam.appBundleId).toBe("com.aivo.pad.app");
    expect(sam.disableHomeButton).toBe(true);
    expect(sam.disableStatusBar).toBe(true);
    expect(sam.exitKioskPassword).toBe("8642");
  });

  it("builds the AirWatch single-app section", () => {
    const profile = buildAirwatchKioskProfile(policy) as { SingleAppMode: Record<string, unknown> };
    expect(profile.SingleAppMode.PayloadType).toBe("com.apple.singleappmode");
    expect(profile.SingleAppMode.AppBundleID).toBe("com.aivo.pad.app");
    expect(profile.SingleAppMode.DisableSleepWakeButton).toBe(true);
    expect(profile.SingleAppMode.StatusBarHidden).toBe(true);
  });

  it("deployKioskProfile records a deploy_kiosk command through the bridge and audits", async () => {
    const [device] = await db.select().from(s.devices).where(eq(s.devices.tenantId, T));
    const cmd = await deployKioskProfile(db, admin, device, policy);
    expect(cmd.status).toBe("sent");
    const rows = await db
      .select()
      .from(s.deviceCommands)
      .where(and(eq(s.deviceCommands.deviceId, device.id), eq(s.deviceCommands.command, "deploy_kiosk")));
    expect(rows.length).toBe(1);
    expect(rows[0].detail).toBe("sandbox"); // no creds → sandbox seam
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "mdm_deploy_kiosk")));
    expect(audit.length).toBe(1);
  });
});

describe("drift application", () => {
  it("a HIGH kiosk finding flips the device to drift; a clean scan restores compliance", async () => {
    const [device] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.status, "compliant")));
    await recordDriftScan(db, device, [{ field: "kiosk.enabled", expected: true, reported: false, severity: "high" }]);
    let [after] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(after.status).toBe("drift");
    await recordDriftScan(db, after, []);
    [after] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(after.status).toBe("compliant");
    // medium-only findings do not flip status
    await recordDriftScan(db, after, [{ field: "restrictions.camera", expected: true, reported: false, severity: "medium" }]);
    [after] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(after.status).toBe("compliant");
  });
});

describe("OTA ring push", () => {
  it("dispatches push_ota to every device in a ring and marks them updated", async () => {
    const ringDevices = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.otaRing, 2)));
    const res = await pushOtaRing(db, admin, 2);
    expect(res.ring).toBe(2);
    expect(res.dispatched).toBe(ringDevices.length);
    const updated = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.otaRing, 2), eq(s.devices.otaUpdated, true)));
    expect(updated.length).toBe(ringDevices.length);
    const cmds = await db.select().from(s.deviceCommands).where(and(eq(s.deviceCommands.tenantId, T), eq(s.deviceCommands.command, "push_ota")));
    expect(cmds.length).toBe(ringDevices.length);
  });
});
