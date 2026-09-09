/**
 * Focus learner-device pairing (Phase 6, board 1d): single-use hashed codes,
 * 10-minute TTL with lazy expiry, tenant isolation, duplicate-installation
 * detection, the PARENT CONFIRMATION gate (nothing links without it),
 * entitlement-checked linking, safe reassignment (sessions end first), and
 * link removal — all with generic denials + full audit.
 *
 * Audit F02/F07 coverage: the server DERIVES management authority (BYOD
 * pairing can only mint unmanaged modes with byod_pairing provenance —
 * capability telemetry claiming Pad/device-owner changes nothing), identity
 * rides the opaque installationId instead of a hardware serial, and a lost
 * redemption response converges by rotating the SAME device's token instead
 * of stranding the code or forking a duplicate device.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import type { FocusPairCapabilityReport } from "@aivo/focus-contract";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  mintPairingCode, redeemPairingCode, confirmPairing, resolvePairing, removeDeviceLink, listPairings,
  type PairingDeviceReport,
} from "../services/focus/pairing";
import { authenticateDevice } from "../services/devices/policy";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";
import { activeLinkedLearnerId } from "../services/focus/policy";
import { isVerifiedAivoPad, resolveLearnerFocusEntitlement } from "../services/focus/entitlement";

const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const capabilityReport = (over: Partial<FocusPairCapabilityReport> = {}): FocusPairCapabilityReport => ({
  platform: "android",
  managementMode: "android_unmanaged",
  capability: "android_screen_pinning",
  capabilityStatus: "setup_incomplete",
  isDeviceOwner: false,
  lockTaskModeState: "LOCK_TASK_MODE_NONE",
  iosAuthorization: null,
  guidedAccess: null,
  iosSelection: null,
  appVersion: "4.2.0",
  appBuild: "420",
  osVersion: "14",
  aivoosVersion: null,
  securityPatch: null,
  lastFocusTestAt: null,
  lastFocusTestPassed: null,
  ...over,
});

const report = (installationId = "inst-byod-0001", over: Partial<PairingDeviceReport> = {}): PairingDeviceReport => ({
  installationId,
  model: "Pixel Tablet",
  platform: "android",
  capabilityReport: capabilityReport(),
  ...over,
});

const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

describe("mint + redeem", () => {
  it("mints a hashed single-use code; the device redeems once into device_connected with a one-time token", async () => {
    const { pairing, code } = await mintPairingCode(db, parent, "liam");
    expect(pairing.state).toBe("code_minted");
    const [row] = await db.select().from(s.focusPairingCodes).where(eq(s.focusPairingCodes.id, pairing.id));
    expect(row.codeHash).not.toContain(code.replace(/-/g, "")); // sha256 at rest, never the raw code
    expect((await audits("focus_pair_mint")).length).toBe(1);

    const redeemed = await redeemPairingCode(db, { code, report: report() });
    if ("error" in redeemed) throw new Error("unexpected denial");
    expect(redeemed.state).toBe("device_connected");
    expect(redeemed.deviceToken).toBeTruthy();
    expect(redeemed.learnerFirstName).toBe("Liam"); // first name only, for the on-device confirm
    // The new device row authenticates with the returned token and carries a
    // SERVER-derived identity: unmanaged mode, byod provenance, installation
    // identity, and honestly no hardware serial.
    const device = await authenticateDevice(db, redeemed.deviceId, redeemed.deviceToken!);
    expect(device).toMatchObject({
      platform: "android",
      managementMode: "android_unmanaged",
      mdmProvider: "none",
      enrollmentProvenance: "byod_pairing",
      installationId: "inst-byod-0001",
      serial: "",
      deviceClass: "tablet",
    });

    // The same code never redeems for a DIFFERENT device/installation.
    expect(await redeemPairingCode(db, { code, report: report("inst-byod-0002") })).toEqual({ error: "PAIRING_DENIED" });
  });

  it("a lost redemption response converges: the SAME installation retries into a rotated token, no duplicate device", async () => {
    const { pairing, code } = await mintPairingCode(db, parent, "liam");
    const first = await redeemPairingCode(db, { code, report: report("inst-retry-1") });
    if ("error" in first) throw new Error("unexpected denial");

    const retried = await redeemPairingCode(db, { code, report: report("inst-retry-1") });
    if ("error" in retried) throw new Error("retry should converge for the same installation");
    expect(retried.pairingId).toBe(first.pairingId);
    expect(retried.deviceId).toBe(first.deviceId); // no forked identity
    expect(retried.deviceToken).toBeTruthy();
    expect(retried.deviceToken).not.toBe(first.deviceToken);
    expect(retried.learnerFirstName).toBe("Liam");

    // Exactly ONE credential works: the rotation killed the lost response's token.
    expect(await authenticateDevice(db, first.deviceId, first.deviceToken!)).toBeNull();
    expect(await authenticateDevice(db, retried.deviceId, retried.deviceToken!)).not.toBeNull();
    // One device row, one pairing row.
    const devices = await db.select().from(s.devices).where(eq(s.devices.installationId, "inst-retry-1"));
    expect(devices).toHaveLength(1);
    expect((await audits("focus_pair_redeem")).some((a) => (a.details as { retriedRedemption?: boolean })?.retriedRedemption === true)).toBe(true);

    // The retry window closes at parent confirmation.
    await confirmPairing(db, parent, { learnerId: "liam", pairingId: pairing.id });
    expect(await redeemPairingCode(db, { code, report: report("inst-retry-1") })).toEqual({ error: "PAIRING_DENIED" });
  });

  it("expires lazily after the 10-minute TTL", async () => {
    const { pairing, code } = await mintPairingCode(db, parent, "liam");
    await db.update(s.focusPairingCodes).set({ expiresAt: new Date(Date.now() - 1_000) }).where(eq(s.focusPairingCodes.id, pairing.id));
    expect(await redeemPairingCode(db, { code, report: report() })).toEqual({ error: "PAIRING_DENIED" });
    const listed = await listPairings(db, T, "liam");
    expect(listed[0].state).toBe("expired_code");
  });

  it("denies a cross-tenant device generically (tenant isolation)", async () => {
    const { code } = await mintPairingCode(db, parent, "liam");
    const [foreign] = await db
      .insert(s.devices)
      .values({ tenantId: "tenant-other", name: "Foreign", serial: "X-1", enrollTokenHash: "aa" })
      .returning();
    const res = await redeemPairingCode(db, { code, report: report(), existingDevice: foreign });
    expect(res).toEqual({ error: "PAIRING_DENIED" });
    const listed = await listPairings(db, T, "liam");
    expect(listed[0].state).toBe("denied");
  });

  it("detects a duplicate installation (an enrolled live device already owns the installationId)", async () => {
    const first = await mintPairingCode(db, parent, "liam");
    const paired = await redeemPairingCode(db, { code: first.code, report: report("inst-dupe-1") });
    if ("error" in paired) throw new Error("unexpected denial");

    // A NEW code redeemed from the same installation would fork the identity.
    const second = await mintPairingCode(db, parent, "maya");
    const res = await redeemPairingCode(db, { code: second.code, report: report("inst-dupe-1") });
    expect(res).toEqual({ error: "PAIRING_DENIED" });
    const listed = await listPairings(db, T, "maya");
    expect(listed[0].state).toBe("duplicate_hardware");
    expect((await audits("focus_pair_redeem")).some((a) => a.outcome === "Blocked")).toBe(true);
  });

  it("F07: forged capability telemetry cannot mint managed authority or Pad inclusion", async () => {
    const { code } = await mintPairingCode(db, parent, "liam");
    // The report CLAIMS a verified Pad with device-owner control; the request
    // platform vocabulary already forbids `aivoos`, and everything in the
    // report is telemetry.
    const redeemed = await redeemPairingCode(db, {
      code,
      report: report("inst-forged-1", {
        capabilityReport: capabilityReport({
          platform: "aivoos",
          managementMode: "aivo_pad",
          capability: "aivoos_verified",
          capabilityStatus: "verified",
          isDeviceOwner: true,
          aivoosVersion: "1.0.0",
        }),
      }),
    });
    if ("error" in redeemed) throw new Error("unexpected denial");
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    expect(device.managementMode).toBe("android_unmanaged"); // server-derived, not the claim
    expect(device.platform).toBe("android");
    expect(device.deviceClass).toBe("tablet");
    expect(device.enrollmentProvenance).toBe("byod_pairing");
    expect(isVerifiedAivoPad(device)).toBe(false);
    const res = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam", device });
    expect(res.granted).toBe(false); // no bundled inclusion, no purchase → denied

    // …and even a hostile row that somehow carries the mode string stays
    // excluded without admin-enrollment provenance (defense in depth).
    await db.update(s.devices).set({ managementMode: "aivo_pad" }).where(eq(s.devices.id, device.id));
    const [hostile] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    expect(isVerifiedAivoPad(hostile)).toBe(false);

    // Paid per-learner access is untouched by any of this: a real purchase
    // still grants through the projection.
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe", externalRef: "sub_paid",
      currentPeriodEnd: null, graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v",
      effectiveAt: new Date().toISOString(),
    });
    const paid = await resolveLearnerFocusEntitlement(db, { tenantId: T, learnerId: "liam", device: hostile });
    expect(paid).toMatchObject({ granted: true, decision: "consumer_active", source: "stripe" });
  });

  it("iOS pairing derives ios_unsupervised and keeps selection COUNTS only", async () => {
    const { code } = await mintPairingCode(db, parent, "liam");
    const redeemed = await redeemPairingCode(db, {
      code,
      report: report("inst-ios-1", {
        platform: "ios",
        model: "iPad",
        capabilityReport: capabilityReport({
          platform: "ios",
          managementMode: "ios_unsupervised",
          capability: "ios_family_controls",
          iosAuthorization: "approved_child",
          guidedAccess: "not_configured",
          iosSelection: { apps: 4, categories: 2, domains: 1 },
          lockTaskModeState: null,
        }),
      }),
    });
    if ("error" in redeemed) throw new Error("unexpected denial");
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    expect(device.managementMode).toBe("ios_unsupervised");
    expect(device.platform).toBe("ios");
    const [code_] = await db.select().from(s.focusPairingCodes).where(eq(s.focusPairingCodes.id, redeemed.pairingId));
    expect(code_.capabilityReport).toMatchObject({
      managementMode: "ios_unsupervised", // snapshot carries the SERVER-held mode
      iosSelection: { apps: 4, categories: 2, domains: 1 },
    });
  });
});

describe("parent confirmation gate", () => {
  it("nothing links before confirm; confirm creates the link, checks entitlement, publishes focus.device.linked", async () => {
    const { pairing, code } = await mintPairingCode(db, parent, "liam");
    const redeemed = await redeemPairingCode(db, { code, report: report() });
    if ("error" in redeemed) throw new Error("unexpected");
    expect(await activeLinkedLearnerId(db, { id: redeemed.deviceId, tenantId: T })).toBeNull(); // not yet

    const confirmed = await confirmPairing(db, parent, { learnerId: "liam", pairingId: pairing.id });
    if ("error" in confirmed) throw new Error("unexpected");
    expect(confirmed.pairing.state).toBe("parent_confirmed");
    expect(confirmed.entitlementGranted).toBe(false); // no Focus purchase yet — link ok, protection paused
    expect(await activeLinkedLearnerId(db, { id: redeemed.deviceId, tenantId: T })).toBe("liam");
    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.device.linked"));
    expect(events.length).toBe(1);
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    expect(device.setupState).toBe("setup_pending");
  });

  it("decline resolves the pairing without a link", async () => {
    const { pairing, code } = await mintPairingCode(db, parent, "liam");
    const redeemed = await redeemPairingCode(db, { code, report: report() });
    if ("error" in redeemed) throw new Error("unexpected");
    const view = await resolvePairing(db, parent, { learnerId: "liam", pairingId: pairing.id, action: "decline" });
    expect(view?.state).toBe("declined");
    expect(await activeLinkedLearnerId(db, { id: redeemed.deviceId, tenantId: T })).toBeNull();
  });

  it("reassignment requires explicit confirmation and safely ends the device's active sessions first", async () => {
    // Link the device to liam, entitle him, and start a live focus session.
    const first = await mintPairingCode(db, parent, "liam");
    const redeemed = await redeemPairingCode(db, { code: first.code, report: report() });
    if ("error" in redeemed) throw new Error("unexpected");
    await confirmPairing(db, parent, { learnerId: "liam", pairingId: first.pairing.id });
    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam", addOnId: "focus", status: "active", origin: "stripe", externalRef: "sub_1",
      currentPeriodEnd: null, graceExpiresAt: null, cancelAtPeriodEnd: false, catalogVersion: "v",
      effectiveAt: new Date().toISOString(),
    });
    const [device] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    await db.insert(s.focusSessions).values({
      tenantId: T, clientOperationId: "op-reassign-1", deviceId: device.id, learnerId: "liam",
      sessionType: "tutor_lesson", sessionRef: "lesson-1", requestedCapability: "android_screen_pinning",
      localDeadline: new Date(Date.now() + 30 * 60_000), state: "active",
    });

    // The already-enrolled device redeems a code minted for MAYA. Its
    // credentials and identity are PRESERVED (deviceToken null).
    const second = await mintPairingCode(db, parent, "maya");
    const re = await redeemPairingCode(db, { code: second.code, report: report(), existingDevice: device });
    if ("error" in re) throw new Error("unexpected");
    expect(re.deviceToken).toBeNull();
    expect(re.deviceId).toBe(device.id);
    expect(re.learnerFirstName).toBe("Maya");

    // A replay of the SAME redeem (lost response) is idempotent.
    const replay = await redeemPairingCode(db, { code: second.code, report: report(), existingDevice: device });
    if ("error" in replay) throw new Error("unexpected");
    expect(replay).toMatchObject({ pairingId: re.pairingId, deviceId: device.id, deviceToken: null });

    const blocked = await confirmPairing(db, parent, { learnerId: "maya", pairingId: second.pairing.id });
    expect(blocked).toEqual({ error: "REASSIGN_CONFIRMATION_REQUIRED" });

    const confirmed = await confirmPairing(db, parent, { learnerId: "maya", pairingId: second.pairing.id, confirmReassign: true });
    if ("error" in confirmed) throw new Error("unexpected");
    expect(await activeLinkedLearnerId(db, { id: device.id, tenantId: T })).toBe("maya");
    // The open session was ended SAFELY (released), never stranded.
    const [session] = await db.select().from(s.focusSessions).where(eq(s.focusSessions.clientOperationId, "op-reassign-1"));
    expect(session.state).toBe("settled");
    expect(session.outcome).toBe("released");
    expect(session.releaseReason).toBe("device_removed");
  });
});

describe("link removal", () => {
  it("removes the active link, ends sessions safely, and publishes focus.device.removed", async () => {
    const { pairing, code } = await mintPairingCode(db, parent, "liam");
    const redeemed = await redeemPairingCode(db, { code, report: report() });
    if ("error" in redeemed) throw new Error("unexpected");
    await confirmPairing(db, parent, { learnerId: "liam", pairingId: pairing.id });
    expect(await removeDeviceLink(db, parent, { learnerId: "liam", deviceId: redeemed.deviceId })).toBe(true);
    expect(await activeLinkedLearnerId(db, { id: redeemed.deviceId, tenantId: T })).toBeNull();
    const events = await db.select().from(s.eventLog).where(eq(s.eventLog.type, "focus.device.removed"));
    expect(events.length).toBe(1);
    // Idempotent-ish: a second removal finds nothing.
    expect(await removeDeviceLink(db, parent, { learnerId: "liam", deviceId: redeemed.deviceId })).toBe(false);
  });
});
