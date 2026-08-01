/**
 * Device MDM truthful command lifecycle (S6 → Focus Phase 18): commands route
 * by the device's PERSISTED mdm_provider (the serial-hash split is gone),
 * provider `none` devices queue on the in-app agent channel, live/sandbox
 * results are recorded honestly (sandbox only outside production), and the
 * optimistic side-effects (OTA installed, wipe revocation) now wait for
 * device acknowledgement evidence.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { remoteAction } from "../services/devices/service";
import {
  bridgeForDevice, dispatchCommand, pushOtaRing, applyCommandAck, deliverAgentCommands,
  buildJamfKioskProfile, buildAirwatchKioskProfile, deployKioskProfile, recordDriftScan,
} from "../services/devices/mdm";
import { PolicyConfig, hashExitPasscode } from "../services/devices/policy";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const anyDevice = async () => {
  const [device] = await db.select().from(s.devices).where(eq(s.devices.tenantId, T));
  return device;
};

const asProvider = async (provider: string) => {
  const device = await anyDevice();
  await db.update(s.devices).set({ mdmProvider: provider }).where(eq(s.devices.id, device.id));
  const [updated] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
  return updated;
};

describe("provider-routed bridges (no serial hash)", () => {
  it("routes by the persisted mdm_provider, never the serial", async () => {
    expect(bridgeForDevice({ mdmProvider: "jamf" })!.name).toBe("jamf");
    expect(bridgeForDevice({ mdmProvider: "workspace_one" })!.name).toBe("airwatch");
    expect(bridgeForDevice({ mdmProvider: "airwatch" })!.name).toBe("airwatch"); // legacy rows
    expect(bridgeForDevice({ mdmProvider: "none" })).toBeNull();
  });

  it("dispatchCommand through a provider records provider_accepted (sandbox seam, non-prod) and audits", async () => {
    const device = await asProvider("jamf");
    const cmd = await dispatchCommand(db, admin, device, "lock");
    expect(cmd.status).toBe("provider_accepted");
    expect(cmd.externalRef.length).toBeGreaterThan(0);
    const rows = await db.select().from(s.deviceCommands).where(and(eq(s.deviceCommands.tenantId, T), eq(s.deviceCommands.deviceId, device.id)));
    expect(rows.length).toBe(1);
    expect(rows[0].bridge).toBe("jamf");
    expect(rows[0].detail).toBe("sandbox"); // no creds outside production → explicit sandbox seam
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "mdm_dispatch")));
    expect(audit.length).toBe(1);
  });

  it("agent-channel devices (provider none) queue, deliver via sync, and never fabricate provider acks", async () => {
    const device = await anyDevice(); // seeded devices default to provider none
    const cmd = await dispatchCommand(db, admin, device, "lock");
    expect(cmd.bridge).toBe("agent");
    expect(cmd.status).toBe("queued"); // no provider call to invent a result from
    const delivered = await deliverAgentCommands(db, device);
    expect(delivered.length).toBe(1);
    expect(delivered[0].status).toBe("delivered");
    // Redelivery is idempotent until the device acknowledges with evidence.
    expect((await deliverAgentCommands(db, device)).length).toBe(1);
  });
});

describe("no sandbox success in production", () => {
  it("missing provider credentials in production fail the command with a reason", async () => {
    const device = await asProvider("jamf");
    const prev = process.env.NODE_ENV;
    (process.env as Record<string, string>).NODE_ENV = "production";
    try {
      const cmd = await dispatchCommand(db, admin, device, "lock");
      expect(cmd.status).toBe("failed");
      expect(cmd.detail).toContain("unconfigured");
      const audit = await db
        .select()
        .from(s.auditEvents)
        .where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "mdm_dispatch")));
      expect(audit[0].outcome).toBe("Blocked");
    } finally {
      (process.env as Record<string, string>).NODE_ENV = prev ?? "test";
    }
  });
});

describe("kiosk profile deployment (Single App Mode)", () => {
  const policy = PolicyConfig.parse({
    kiosk: { enabled: true, allowedApps: ["com.aivo.mobile", "com.aivo.reader"], lockHome: true, blockStatusBar: true, exitPasscode: "8642" },
  });

  it("builds the Jamf payloads (com.apple.applicationaccess.new + singleappmode)", () => {
    const profile = buildJamfKioskProfile(policy) as { payloads: Record<string, unknown>[] };
    const [access, sam] = profile.payloads;
    expect(access.payloadType).toBe("com.apple.applicationaccess.new");
    expect(access.allowedApps).toEqual([{ bundleId: "com.aivo.mobile" }, { bundleId: "com.aivo.reader" }]);
    expect(sam.payloadType).toBe("com.apple.singleappmode");
    expect(sam.appBundleId).toBe("com.aivo.mobile");
    expect(sam.disableHomeButton).toBe(true);
    expect(sam.disableStatusBar).toBe(true);
    expect(sam.exitKioskPassword).toBe("8642"); // plaintext (not yet persisted/hashed)
  });

  it("never embeds a hashed-at-rest passcode in an MDM profile", () => {
    const hashed = PolicyConfig.parse({
      kiosk: { ...policy.kiosk, exitPasscode: hashExitPasscode("8642") },
    });
    const profile = buildJamfKioskProfile(hashed) as { payloads: Record<string, unknown>[] };
    expect(profile.payloads[1].exitKioskPassword).toBeUndefined();
  });

  it("builds the AirWatch single-app section", () => {
    const profile = buildAirwatchKioskProfile(policy) as { SingleAppMode: Record<string, unknown> };
    expect(profile.SingleAppMode.PayloadType).toBe("com.apple.singleappmode");
    expect(profile.SingleAppMode.AppBundleID).toBe("com.aivo.mobile");
    expect(profile.SingleAppMode.DisableSleepWakeButton).toBe(true);
    expect(profile.SingleAppMode.StatusBarHidden).toBe(true);
  });

  it("deployKioskProfile records a deploy_kiosk command through the provider bridge and audits", async () => {
    const device = await asProvider("workspace_one");
    const cmd = await deployKioskProfile(db, admin, device, policy);
    expect(cmd.status).toBe("provider_accepted");
    const rows = await db
      .select()
      .from(s.deviceCommands)
      .where(and(eq(s.deviceCommands.deviceId, device.id), eq(s.deviceCommands.command, "deploy_kiosk")));
    expect(rows.length).toBe(1);
    expect(rows[0].bridge).toBe("airwatch");
    expect(rows[0].detail).toBe("sandbox"); // no creds → sandbox seam (non-prod only)
    const audit = await db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, "mdm_deploy_kiosk")));
    expect(audit.length).toBe(1);
  });

  it("agent devices record deploy_kiosk as cancelled (kiosk enforced via policy sync, not MDM)", async () => {
    const device = await anyDevice();
    const cmd = await deployKioskProfile(db, admin, device, policy);
    expect(cmd.status).toBe("cancelled");
    expect(cmd.externalRef).toBe("no_mdm_provider");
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

describe("OTA ring push (installed only after device acknowledgement)", () => {
  it("dispatches push_ota to every device in a ring but does NOT mark them updated", async () => {
    await db.update(s.devices).set({ otaUpdated: false }).where(eq(s.devices.tenantId, T));
    const ringDevices = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.otaRing, 2)));
    const res = await pushOtaRing(db, admin, 2);
    expect(res.ring).toBe(2);
    expect(res.dispatched).toBe(ringDevices.length);
    const updated = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.otaRing, 2), eq(s.devices.otaUpdated, true)));
    expect(updated.length).toBe(0); // dispatch is not installation
    const cmds = await db.select().from(s.deviceCommands).where(and(eq(s.deviceCommands.tenantId, T), eq(s.deviceCommands.command, "push_ota")));
    expect(cmds.length).toBe(ringDevices.length);
  });

  it("the device's ack marks it updated (evidence-gated)", async () => {
    await db.update(s.devices).set({ otaUpdated: false }).where(eq(s.devices.tenantId, T));
    await pushOtaRing(db, admin, 2);
    const [device] = await db.select().from(s.devices).where(and(eq(s.devices.tenantId, T), eq(s.devices.otaRing, 2)));
    const [cmd] = await db
      .select()
      .from(s.deviceCommands)
      .where(and(eq(s.deviceCommands.deviceId, device.id), eq(s.deviceCommands.command, "push_ota")));
    await applyCommandAck(db, device, { id: cmd.id, state: "completed" });
    const [after] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(after.otaUpdated).toBe(true);
  });
});

describe("wipe keeps the command channel until verified delivery", () => {
  it("remoteAction wipe marks the device wiped but leaves the token; the ACK revokes it", async () => {
    const device = await anyDevice();
    const view = await remoteAction(db, admin, device.id, "wipe");
    expect(view!.statusKind).toBe("wiped");
    let [after] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(after.enrollTokenHash).not.toBe(""); // channel alive to deliver + ack the wipe
    const [cmd] = await db
      .select()
      .from(s.deviceCommands)
      .where(and(eq(s.deviceCommands.deviceId, device.id), eq(s.deviceCommands.command, "wipe")));
    await applyCommandAck(db, after, { id: cmd.id, state: "device_acknowledged" });
    [after] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(after.enrollTokenHash).toBe(""); // now fails closed everywhere
    expect(after.revokedAt).not.toBeNull();
  });
});
