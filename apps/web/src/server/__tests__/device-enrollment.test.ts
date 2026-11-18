/**
 * Real enrollment issuance: mint (hashed, audited) → redeem-once (device row
 * + working token) → reuse denied; lazy expiry; cancel; revocation (explicit
 * + implicit via wipe) fails device auth closed.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { and, eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  createEnrollment, listEnrollments, cancelEnrollment, redeemEnrollment,
  revokeDeviceEnrollment, buildProvisioningPayload, normalizeCode, PAD_ADMIN_COMPONENT,
  ENROLLMENT_KIND_EXTRA, ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID,
} from "../services/devices/enrollment";
import { authenticateDevice, hashEnrollToken } from "../services/devices/policy";
import { applyCommandAck } from "../services/devices/mdm";
import { remoteAction } from "../services/devices/service";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const API = "https://app.aivolearning.test";
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const audits = (action: string) =>
  db.select().from(s.auditEvents).where(and(eq(s.auditEvents.tenantId, T), eq(s.auditEvents.action, action)));

describe("mint", () => {
  it("returns the raw code once, stores only the hash, audits, and builds the provisioning payload", async () => {
    const mint = await createEnrollment(db, admin, { name: "Cart C Pad", pool: "cart-c", ttlMinutes: 30, apiBase: API });
    expect(mint.code).toMatch(/^AIVO-[A-Z2-9]{4}-[A-Z2-9]{4}$/);
    expect(mint.enrollment.status).toBe("pending");
    const [row] = await db.select().from(s.deviceEnrollments).where(eq(s.deviceEnrollments.id, mint.enrollment.id));
    expect(row.codeHash).toBe(hashEnrollToken(normalizeCode(mint.code)));
    expect(JSON.stringify(row)).not.toContain(mint.code); // raw code never stored
    expect((await audits("device_enrollment_mint")).length).toBe(1);

    const extras = mint.provisioning.payload["android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"] as Record<string, string>;
    expect(extras.aivoEnrollmentCode).toBe(mint.code);
    expect(extras.aivoApiBase).toBe(API);
    expect(mint.provisioning.payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_COMPONENT_NAME"]).toBe(PAD_ADMIN_COMPONENT);
    expect(mint.provisioning.complete).toBe(false); // APK env not configured in tests — honest flag
  });

  it("the admin extras carry an enrollment kind only when one is given", () => {
    const pad = buildProvisioningPayload("AIVO-TEST-TEST", API);
    const padExtras = pad.payload["android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"] as Record<string, unknown>;
    expect(padExtras).toEqual({ aivoEnrollmentCode: "AIVO-TEST-TEST", aivoApiBase: API });

    const focus = buildProvisioningPayload("AIVO-TEST-TEST", API, ENROLLMENT_KIND_FOCUS_MANAGED_ANDROID);
    const focusExtras = focus.payload["android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"] as Record<string, unknown>;
    expect(focusExtras).toEqual({
      aivoEnrollmentCode: "AIVO-TEST-TEST",
      aivoApiBase: API,
      [ENROLLMENT_KIND_EXTRA]: "focus_managed_android",
    });
  });

  it("payload completeness flips only when the APK env is configured", () => {
    const before = buildProvisioningPayload("AIVO-TEST-TEST", API);
    expect(before.complete).toBe(false);
    process.env.AIVO_PAD_APK_URL = "https://cdn.aivolearning.test/pad.apk";
    process.env.AIVO_PAD_APK_CHECKSUM = "abc123";
    try {
      const after = buildProvisioningPayload("AIVO-TEST-TEST", API);
      expect(after.complete).toBe(true);
      expect(after.payload["android.app.extra.PROVISIONING_DEVICE_ADMIN_PACKAGE_DOWNLOAD_LOCATION"]).toBe("https://cdn.aivolearning.test/pad.apk");
    } finally {
      delete process.env.AIVO_PAD_APK_URL;
      delete process.env.AIVO_PAD_APK_CHECKSUM;
    }
  });
});

describe("redeem", () => {
  it("creates the device with the enrollment's name/pool and issues a WORKING token, exactly once", async () => {
    const mint = await createEnrollment(db, admin, { name: "Rm 22 Pad", pool: "rm-22", apiBase: API });
    const result = await redeemEnrollment(db, { code: mint.code, serial: "PAD-1234", model: "Aivo Pad 11" });
    expect("deviceId" in result).toBe(true);
    if ("error" in result) throw new Error("unexpected");
    // The issued token authenticates the device (the whole point).
    const device = await authenticateDevice(db, result.deviceId, result.enrollToken);
    expect(device).toBeTruthy();
    expect(device!.pool).toBe("rm-22");
    expect(device!.name).toBe("Rm 22 Pad");
    expect((await audits("device_enrolled")).length).toBe(1);

    // Single use: same code again is refused; typed variants normalize.
    expect(await redeemEnrollment(db, { code: mint.code, serial: "PAD-9999" })).toEqual({ error: "ALREADY_USED" });
    expect(await redeemEnrollment(db, { code: " aivo-zzzz-zzzz ", serial: "PAD-0000" })).toEqual({ error: "INVALID_CODE" });
  });

  it("expired codes are refused (lazy expiry) and surface as expired in the console list", async () => {
    const mint = await createEnrollment(db, admin, { apiBase: API });
    await db
      .update(s.deviceEnrollments)
      .set({ expiresAt: new Date(Date.now() - 60_000) })
      .where(eq(s.deviceEnrollments.id, mint.enrollment.id));
    expect(await redeemEnrollment(db, { code: mint.code, serial: "PAD-1" })).toEqual({ error: "EXPIRED" });
    const listed = await listEnrollments(db, admin);
    expect(listed.find((e) => e.id === mint.enrollment.id)?.status).toBe("expired");
  });

  it("cancelled codes can never be redeemed", async () => {
    const mint = await createEnrollment(db, admin, { apiBase: API });
    const cancelled = await cancelEnrollment(db, admin, mint.enrollment.id);
    expect(cancelled?.status).toBe("revoked");
    expect(await redeemEnrollment(db, { code: mint.code, serial: "PAD-1" })).toEqual({ error: "ALREADY_USED" });
    expect((await audits("device_enrollment_cancel")).length).toBe(1);
  });
});

describe("revocation fails closed", () => {
  it("explicit revoke clears the token — the device can no longer authenticate", async () => {
    const mint = await createEnrollment(db, admin, { apiBase: API });
    const result = await redeemEnrollment(db, { code: mint.code, serial: "PAD-77" });
    if ("error" in result) throw new Error("unexpected");
    expect(await authenticateDevice(db, result.deviceId, result.enrollToken)).toBeTruthy();
    expect(await revokeDeviceEnrollment(db, admin, result.deviceId)).toBe(true);
    expect(await authenticateDevice(db, result.deviceId, result.enrollToken)).toBeNull();
    expect((await audits("device_enrollment_revoke")).length).toBe(1);
  });

  it("wipe revokes enrollment only after the device acknowledges the wipe command", async () => {
    const mint = await createEnrollment(db, admin, { apiBase: API });
    const result = await redeemEnrollment(db, { code: mint.code, serial: "PAD-88" });
    if ("error" in result) throw new Error("unexpected");
    await remoteAction(db, admin, result.deviceId, "wipe");
    // The command channel STAYS alive until verified delivery — a wipe that
    // instantly revoked the token could never be delivered to an agent device.
    const device = await authenticateDevice(db, result.deviceId, result.enrollToken);
    expect(device).toBeTruthy();
    const [cmd] = await db
      .select()
      .from(s.deviceCommands)
      .where(and(eq(s.deviceCommands.deviceId, result.deviceId), eq(s.deviceCommands.command, "wipe")));
    await applyCommandAck(db, device!, { id: cmd.id, state: "device_acknowledged" });
    expect(await authenticateDevice(db, result.deviceId, result.enrollToken)).toBeNull(); // now fails closed
  });
});
