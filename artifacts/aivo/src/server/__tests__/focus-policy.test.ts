/**
 * Focus policy (Phase 10): FocusPolicySchema validation (FOCUS_POLICY_LIMITS
 * bounds, additive-only accessibility allowances, forward-compatible
 * defaults), canonical checksum, the district PolicyConfig focus block with
 * pool-over-fleet, guardian parent policy CRUD, and effective-policy
 * resolution (managed → district; BYOD → linked learner's parent policy;
 * unlinked BYOD → null, fail closed) with the device-facing envelope.
 */
import { beforeEach, describe, expect, it } from "vitest";
import { eq } from "drizzle-orm";
import { DEFAULT_FOCUS_POLICY } from "@aivo/focus-contract";
import { createTestDb, type Db } from "../db/client";
import { seed } from "../db/seed";
import * as s from "../db/schema";
import { DEFAULT_TENANT_ID as T, type Actor } from "../core/rbac";
import { FocusPolicySchema, focusPolicyChecksum, DEFAULT_FOCUS_POLICY_PARSED } from "../services/focus/policy-schema";
import {
  getParentFocusPolicy, upsertParentFocusPolicy, effectiveFocusPolicyForDevice, isManagedDevice,
} from "../services/focus/policy";
import { upsertPolicy, PolicyConfig, listPolicies } from "../services/devices/policy";

const admin: Actor = { id: "ppl-okafor", role: "district_admin", tenantId: T };
const parent: Actor = { id: "ppl-sarah", role: "parent", tenantId: T };
let db: Db;
beforeEach(async () => {
  db = await createTestDb();
  await seed(db);
});

describe("FocusPolicySchema", () => {
  it("parses {} to the shared DEFAULT_FOCUS_POLICY (allowances sorted)", () => {
    expect(DEFAULT_FOCUS_POLICY_PARSED).toEqual({
      ...DEFAULT_FOCUS_POLICY,
      accessibilityAllowances: [...DEFAULT_FOCUS_POLICY.accessibilityAllowances].sort(),
    });
  });

  it("enforces FOCUS_POLICY_LIMITS bounds", () => {
    expect(FocusPolicySchema.safeParse({ maxSessionMinutes: 4 }).success).toBe(false);
    expect(FocusPolicySchema.safeParse({ maxSessionMinutes: 121 }).success).toBe(false);
    expect(FocusPolicySchema.safeParse({ breakAllowance: { count: 7 } }).success).toBe(false);
    expect(FocusPolicySchema.safeParse({ offlinePolicyLifetimeHours: 0 }).success).toBe(false);
    expect(FocusPolicySchema.safeParse({ schedule: [{ days: [8], start: "08:00", end: "18:00" }] }).success).toBe(false);
    expect(FocusPolicySchema.safeParse({ maxSessionMinutes: 60 }).success).toBe(true);
  });

  it("accessibility allowances are ADDITIVE-ONLY — the baseline set can never be removed", () => {
    const stripped = FocusPolicySchema.parse({ accessibilityAllowances: [] });
    expect(stripped.accessibilityAllowances).toEqual([...DEFAULT_FOCUS_POLICY.accessibilityAllowances].sort());
    const partial = FocusPolicySchema.parse({ accessibilityAllowances: ["voice_control"] });
    expect(partial.accessibilityAllowances).toContain("external_switch_hardware"); // re-unioned
  });

  it("checksums are canonical (key order irrelevant) and change with content", () => {
    const a = FocusPolicySchema.parse({ enabled: true, maxSessionMinutes: 30 });
    const b = FocusPolicySchema.parse({ maxSessionMinutes: 30, enabled: true });
    expect(focusPolicyChecksum(a)).toBe(focusPolicyChecksum(b));
    expect(focusPolicyChecksum(a)).not.toBe(focusPolicyChecksum(DEFAULT_FOCUS_POLICY_PARSED));
  });
});

describe("parent policy CRUD (guardian-scoped at the route)", () => {
  it("defaults before any save; upsert bumps version + checksum and audits; changes apply next session", async () => {
    const before = await getParentFocusPolicy(db, T, "liam");
    expect(before.version).toBe(0);
    expect(before.config.enabled).toBe(false);

    const v1 = await upsertParentFocusPolicy(db, parent, "liam", { enabled: true, maxSessionMinutes: 30 });
    expect(v1.version).toBe(1);
    expect(v1.config.enabled).toBe(true);
    const v2 = await upsertParentFocusPolicy(db, parent, "liam", { ...v1.config, maxSessionMinutes: 60 });
    expect(v2.version).toBe(2);
    expect(v2.checksum).not.toBe(v1.checksum);
    const audits = await db.select().from(s.auditEvents).where(eq(s.auditEvents.action, "focus_policy_update"));
    expect(audits.length).toBe(2);
  });
});

describe("effective resolution", () => {
  it("managed device → district focus block, pool over fleet", async () => {
    const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
    await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({ ...fleet.config, focus: { enabled: true, maxSessionMinutes: 40 } }));
    await upsertPolicy(db, admin, "pool:rm-14", PolicyConfig.parse({ focus: { enabled: true, maxSessionMinutes: 25 } }));

    const [pooled] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x41a9")); // pool rm-14
    const [unpooled] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
    await db.update(s.devices).set({ managementMode: "aivo_pad" }).where(eq(s.devices.id, pooled.id));
    await db.update(s.devices).set({ managementMode: "aivo_pad" }).where(eq(s.devices.id, unpooled.id));
    const [p] = await db.select().from(s.devices).where(eq(s.devices.id, pooled.id));
    const [u] = await db.select().from(s.devices).where(eq(s.devices.id, unpooled.id));
    expect(isManagedDevice(p)).toBe(true);

    const pooledEnv = await effectiveFocusPolicyForDevice(db, p);
    expect(pooledEnv!.scope).toBe("pool:rm-14");
    expect(pooledEnv!.config.maxSessionMinutes).toBe(25);
    const fleetEnv = await effectiveFocusPolicyForDevice(db, u);
    expect(fleetEnv!.scope).toBe("fleet");
    expect(fleetEnv!.config.maxSessionMinutes).toBe(40);

    // Envelope integrity: version + canonical checksum + validity window.
    expect(fleetEnv!.checksum).toBe(focusPolicyChecksum(fleetEnv!.config));
    expect(new Date(fleetEnv!.validUntil).getTime()).toBe(
      new Date(fleetEnv!.generatedAt).getTime() + fleetEnv!.config.offlinePolicyLifetimeHours * 3_600_000,
    );
  });

  it("BYOD → the LINKED learner's parent policy; unlinked BYOD → null (fail closed)", async () => {
    const [byod] = await db
      .insert(s.devices)
      .values({ tenantId: T, name: "BYOD", serial: "BYOD-3", enrollTokenHash: "aa", managementMode: "android_unmanaged", mdmProvider: "none" })
      .returning();
    expect(await effectiveFocusPolicyForDevice(db, byod)).toBeNull();

    await db.insert(s.learnerDeviceLinks).values({ tenantId: T, deviceId: byod.id, learnerId: "liam", state: "active" });
    await upsertParentFocusPolicy(db, parent, "liam", { enabled: true, maxSessionMinutes: 20 });
    const env = await effectiveFocusPolicyForDevice(db, byod);
    expect(env!.scope).toBe("parent");
    expect(env!.version).toBe(1);
    expect(env!.config.maxSessionMinutes).toBe(20);
  });

  it("the focus envelope carries no kiosk secrets (the exit passcode lives outside the focus block)", async () => {
    const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
    await upsertPolicy(db, admin, "fleet", PolicyConfig.parse({ ...fleet.config, focus: { enabled: true } }));
    const [device] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
    await db.update(s.devices).set({ managementMode: "aivo_pad" }).where(eq(s.devices.id, device.id));
    const [d] = await db.select().from(s.devices).where(eq(s.devices.id, device.id));
    const env = await effectiveFocusPolicyForDevice(db, d);
    expect(JSON.stringify(env)).not.toContain("exitPasscode");
    expect(JSON.stringify(env)).not.toContain("2468");
  });
});
