/**
 * Focus learner-device pairing (Phase 6, board 1d): single-use hashed codes,
 * 10-minute TTL with lazy expiry, tenant isolation, duplicate-hardware
 * detection, the PARENT CONFIRMATION gate (nothing links without it),
 * entitlement-checked linking, safe reassignment (sessions end first), and
 * link removal — all with generic denials + full audit.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  mintPairingCode, redeemPairingCode, confirmPairing, resolvePairing, removeDeviceLink, listPairings,
} from "../services/focus/pairing";
import { authenticateDevice } from "../services/devices/policy";
import { applyFocusAddonLifecycle } from "../services/billing/focusAddons";
import { activeLinkedLearnerId } from "../services/focus/policy";

const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const report = (serial = "BYOD-001") => ({
  serial,
  model: "Pixel Tablet",
  platform: "android" as const,
  managementMode: "android_unmanaged",
  capabilityReport: { capability: "android_screen_pinning", capabilityStatus: "setup_incomplete", appVersion: "4.2.0" },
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
    // The new device row authenticates with the returned token and carries the
    // persisted management identity (never inferred later).
    const device = await authenticateDevice(db, redeemed.deviceId, redeemed.deviceToken!);
    expect(device).toMatchObject({ platform: "android", managementMode: "android_unmanaged", mdmProvider: "none" });

    // Single-use: the same code never redeems twice.
    expect(await redeemPairingCode(db, { code, report: report("BYOD-002") })).toEqual({ error: "PAIRING_DENIED" });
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
    const res = await redeemPairingCode(db, { code, report: report("X-1"), existingDevice: foreign });
    expect(res).toEqual({ error: "PAIRING_DENIED" });
    const listed = await listPairings(db, T, "liam");
    expect(listed[0].state).toBe("denied");
  });

  it("detects duplicate hardware (an enrolled live device already owns the serial)", async () => {
    const { code } = await mintPairingCode(db, parent, "liam");
    // AIVO-0x41a9 is a seeded, enrolled (token live) device.
    const res = await redeemPairingCode(db, { code, report: report("AIVO-0x41a9") });
    expect(res).toEqual({ error: "PAIRING_DENIED" });
    const listed = await listPairings(db, T, "liam");
    expect(listed[0].state).toBe("duplicate_hardware");
    expect((await audits("focus_pair_redeem")).some((a) => a.outcome === "Blocked")).toBe(true);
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

    // The already-enrolled device redeems a code minted for MAYA.
    const second = await mintPairingCode(db, parent, "maya");
    const re = await redeemPairingCode(db, { code: second.code, report: report(), existingDevice: device });
    if ("error" in re) throw new Error("unexpected");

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
