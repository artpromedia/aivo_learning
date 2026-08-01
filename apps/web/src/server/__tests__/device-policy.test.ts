/**
 * AIVO Pad device policy: canonical PolicyConfig validation, version+checksum
 * lifecycle, the device pull-sync diff protocol (add/update/remove), passcode
 * redaction on device-facing configs, enrollment-token device auth, and the
 * kiosk drift scan.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import {
  PolicyConfig, DEFAULT_POLICY, policyChecksum, listPolicies, upsertPolicy,
  effectivePolicyFor, diffPoliciesForDevice, deviceFacingConfig,
  authenticateDevice, hashEnrollToken, hashExitPasscode,
} from "../services/devices/policy";
import { scanDrift } from "../services/devices/mdm";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

const device = async (serial = "AIVO-0x41a9") => {
  const [row] = await db.select().from(s.devices).where(eq(s.devices.serial, serial));
  return row;
};

describe("PolicyConfig schema", () => {
  it("fills legacy-compatible defaults from an empty object", () => {
    expect(DEFAULT_POLICY.kiosk.mode).toBe("single_app");
    // The real app package — the stale com.aivo.pad.app id is gone.
    expect(DEFAULT_POLICY.kiosk.allowedApps).toEqual(["com.aivo.mobile"]);
    expect(DEFAULT_POLICY.lessonLock.unlockOn).toBe("lesson_complete");
    expect(DEFAULT_POLICY.limits.maxOfflineDays).toBe(7);
    expect(DEFAULT_POLICY.flags.restrictExternalLinks).toBe(true);
    // Focus block (Phase 10): present with safe defaults, off until enabled.
    expect(DEFAULT_POLICY.focus.enabled).toBe(false);
    expect(DEFAULT_POLICY.focus.maxSessionMinutes).toBe(45);
  });

  it("rejects malformed study windows and passcodes", () => {
    expect(PolicyConfig.safeParse({ studyWindows: [{ days: ["mon"], start: "25:00", end: "18:00" }] }).success).toBe(false);
    expect(PolicyConfig.safeParse({ kiosk: { exitPasscode: "12" } }).success).toBe(false);
  });

  it("checksums are canonical — key order does not matter", () => {
    const a = PolicyConfig.parse({ kiosk: { enabled: true, lockHome: true } });
    const b = PolicyConfig.parse({ kiosk: { lockHome: true, enabled: true } });
    expect(policyChecksum(a)).toBe(policyChecksum(b));
    expect(policyChecksum(a)).not.toBe(policyChecksum(DEFAULT_POLICY));
  });
});

describe("policy CRUD + versioning", () => {
  it("update bumps the version and recomputes the checksum, audited; the passcode is write-only", async () => {
    const [before] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
    // Admin reads never return the exit passcode (write-only secret).
    expect(before.config.kiosk.exitPasscode).toBeNull();
    const next = PolicyConfig.parse({ ...before.config, lessonLock: { ...before.config.lessonLock, maxSessionMinutes: 30 } });
    const updated = await upsertPolicy(db, admin, "fleet", next);
    expect(updated.version).toBe(before.version + 1);
    expect(updated.checksum).not.toBe(before.checksum);
    // The redacted round-trip PRESERVED the stored secret ("2468", seeded as
    // legacy plaintext) and migrated it to a strong hash on write — so the
    // stored checksum covers next + the hashed passcode.
    const stored = { ...next, kiosk: { ...next.kiosk, exitPasscode: hashExitPasscode("2468") } };
    expect(updated.checksum).toBe(policyChecksum(stored));
    const { config: persisted } = await effectivePolicyFor(db, await device());
    expect(persisted.kiosk.exitPasscode).toBe(hashExitPasscode("2468")); // plaintext never persists again
    const audit = await db.select().from(s.auditEvents).where(eq(s.auditEvents.action, "device_policy_update"));
    expect(audit.length).toBe(1);
  });

  it("pool policy wins over the fleet default for pooled devices", async () => {
    await upsertPolicy(db, admin, "pool:rm-14", PolicyConfig.parse({ lessonLock: { enabled: false } }));
    const pooled = await device("AIVO-0x41a9"); // pool rm-14
    const unpooled = await device("AIVO-0x39c4"); // no pool
    expect((await effectivePolicyFor(db, pooled)).scope).toBe("pool:rm-14");
    expect((await effectivePolicyFor(db, pooled)).config.lessonLock.enabled).toBe(false);
    expect((await effectivePolicyFor(db, unpooled)).scope).toBe("fleet");
    expect((await effectivePolicyFor(db, unpooled)).config.lessonLock.enabled).toBe(true); // seeded fleet policy
  });
});

describe("device pull-sync diff protocol", () => {
  it("unknown versions → add; stale → update; current → no action; orphan scopes → remove", async () => {
    const d = await device();
    // Device has nothing yet → the seeded fleet policy arrives as an add.
    let diff = await diffPoliciesForDevice(db, d, {});
    expect(diff).toHaveLength(1);
    expect(diff[0]).toMatchObject({ action: "add", scope: "fleet", version: 1 });
    expect(diff[0].config).toBeDefined();

    // Device is current → empty diff.
    diff = await diffPoliciesForDevice(db, d, { fleet: 1 });
    expect(diff).toHaveLength(0);

    // Fleet policy updated → stale version yields an update at v2.
    const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
    await upsertPolicy(db, admin, "fleet", fleet.config);
    diff = await diffPoliciesForDevice(db, d, { fleet: 1 });
    expect(diff).toHaveLength(1);
    expect(diff[0]).toMatchObject({ action: "update", scope: "fleet", version: 2 });

    // Device still holds a scope that no longer applies → remove.
    diff = await diffPoliciesForDevice(db, d, { fleet: 2, "pool:old-cart": 3 });
    expect(diff).toHaveLength(1);
    expect(diff[0]).toMatchObject({ action: "remove", scope: "pool:old-cart" });
  });

  it("device-facing configs never carry the kiosk exit passcode", async () => {
    const d = await device();
    const diff = await diffPoliciesForDevice(db, d, {});
    expect(diff[0].config!.kiosk.exitPasscode).toBeNull();
    // …while the stored policy still has it (seeded as 2468).
    const { config } = await effectivePolicyFor(db, d);
    expect(config.kiosk.exitPasscode).toBe("2468");
    expect(deviceFacingConfig(config).kiosk.exitPasscode).toBeNull();
  });
});

describe("device enrollment auth", () => {
  it("accepts the enrolled token, rejects bad/absent tokens and unprovisioned devices", async () => {
    const d = await device("AIVO-0x41a9");
    expect(await authenticateDevice(db, d.id, "aivopad-demo-AIVO-0x41a9")).toBeTruthy();
    expect(await authenticateDevice(db, d.id, "wrong-token")).toBeNull();
    expect(await authenticateDevice(db, d.id, null)).toBeNull();
    // Unprovisioned (empty hash) fails closed even with an "empty" token.
    await db.update(s.devices).set({ enrollTokenHash: "" }).where(eq(s.devices.id, d.id));
    expect(await authenticateDevice(db, d.id, "")).toBeNull();
    expect(await authenticateDevice(db, d.id, "anything")).toBeNull();
    expect(hashEnrollToken("x")).toHaveLength(64);
  });
});

describe("kiosk drift scan", () => {
  it("kiosk mismatches are HIGH severity; restriction mismatches are medium; unreported fields are skipped", async () => {
    const d = await device();
    const { config } = await effectivePolicyFor(db, d);
    const findings = scanDrift(config, {
      kiosk: { enabled: false, allowedApps: ["com.other.app"] },
      restrictions: { installUnknownApps: true },
    });
    const byField = Object.fromEntries(findings.map((f) => [f.field, f.severity]));
    expect(byField["kiosk.enabled"]).toBe("high");
    expect(byField["kiosk.allowedApps"]).toBe("high");
    expect(byField["restrictions.installUnknownApps"]).toBe("medium");
    expect(byField["kiosk.mode"]).toBeUndefined(); // not reported → not drift
    expect(scanDrift(config, { kiosk: { enabled: true, mode: "single_app" } })).toHaveLength(0);
  });
});
