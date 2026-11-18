/**
 * Focus enterprise rollout flags & independent device enforcement tier clamping.
 *
 * Verifies:
 *  1. All 5 Focus enterprise flags (`focusSessions`, `focusSessionV2Protocol`,
 *     `focusIosShields`, `focusAndroidPinning`, `focusManagedAndroid`) resolve
 *     from durable tenant overrides (`resolveWebTenantFlags`) with `AIVO_KILL_*`
 *     kill switches taking immediate precedence.
 *  2. iOS FamilyControls clamping (`focusIosShields=false` / killed) ->
 *     `in_app_focus_only` + `effectiveEnforcementTier: "guard_only"`, never
 *     commanding `iosShieldsRequired`.
 *  3. Standard Android screen pinning clamping (`focusAndroidPinning=false` /
 *     killed) -> `in_app_focus_only` + `effectiveEnforcementTier: "guard_only"`,
 *     `screenPinningAllowed: false`.
 *  4. Managed Android Device Owner gating (`focusManagedAndroid=false` /
 *     killed) -> refuses provisioning/enrollment (`403 MANAGED_ANDROID_DISABLED`),
 *     refuses `managed_android_lock_task` starts, cancels outbound
 *     `android_lock_task` / `lock` / `deploy_kiosk` agent commands on sync, and
 *     emits an immediate `focus_release` command if a device reports
 *     `LOCK_TASK_MODE_LOCKED`.
 *  5. Mid-session `focusSessions=false` / `AIVO_KILL_FOCUS=1` blocks NEW starts
 *     while keeping replay, `settleFocusSession`, and `release.ts` adult/device
 *     release workflows 100% live and idempotent.
 */
import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from "vitest";
import os from "node:os";
import path from "node:path";
import { and, eq } from "drizzle-orm";
import { FOCUS_PROTOCOL_VERSION, type FocusSessionStartRequest } from "@aivo/focus-contract";
import {
  __resetWebTenantFlagCacheForTests,
  __setWebTenantFlagLoaderForTests,
} from "@/server/services/tenant-flags";

let currentCookie: string | undefined;
vi.mock("next/headers", () => ({
  cookies: async () => ({
    get: (name: string) => (name === "aivo_session" && currentCookie ? { value: currentCookie } : undefined),
  }),
  headers: async () => ({ get: () => null }),
}));

const ORIG_ENV = { ...process.env };

let T: string;
beforeAll(async () => {
  process.env.PGLITE_DATA_DIR = path.join(
    os.tmpdir(),
    `aivo-focus-tier-clamp-${Date.now()}-${Math.random().toString(36).slice(2)}`,
  );
  const { getDb } = await import("@/server/db/client");
  const { DEFAULT_TENANT_ID } = await import("@/server/core/rbac");
  T = DEFAULT_TENANT_ID;
  await getDb();
}, 120_000);

beforeEach(() => {
  process.env = { ...ORIG_ENV, PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR };
  delete process.env.AIVO_KILL_FOCUS;
  delete process.env.AIVO_KILL_FOCUS_IOS_SHIELDS;
  delete process.env.AIVO_KILL_FOCUS_ANDROID_PINNING;
  delete process.env.AIVO_KILL_FOCUS_MANAGED_ANDROID;
  __resetWebTenantFlagCacheForTests();
  __setWebTenantFlagLoaderForTests(async () => ({
    focusSessions: true,
    focusSessionV2Protocol: true,
    focusIosShields: true,
    focusAndroidPinning: true,
    focusManagedAndroid: true,
  }));
});

afterEach(() => {
  __setWebTenantFlagLoaderForTests(null);
  __resetWebTenantFlagCacheForTests();
  currentCookie = undefined;
  process.env = { ...ORIG_ENV, PGLITE_DATA_DIR: process.env.PGLITE_DATA_DIR };
});

describe("Focus 5-flag tenant resolution & kill-switch precedence", () => {
  it("resolves all 5 Focus flags per tenant and lets AIVO_KILL_* override enabled tenant flags", async () => {
    const { resolveFocusTenantRollout } = await import("../rollout");

    __setWebTenantFlagLoaderForTests(async (tenantId) =>
      tenantId === "tenant-pilot"
        ? {
            focusSessions: true,
            focusSessionV2Protocol: true,
            focusIosShields: true,
            focusAndroidPinning: true,
            focusManagedAndroid: false,
          }
        : {
            focusSessions: false,
            focusSessionV2Protocol: true,
            focusIosShields: false,
            focusAndroidPinning: false,
            focusManagedAndroid: false,
          },
    );

    const pilot = await resolveFocusTenantRollout("tenant-pilot");
    expect(pilot).toEqual({
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: true,
      focusAndroidPinning: true,
      focusManagedAndroid: false,
      globallyKilled: false,
    });

    const other = await resolveFocusTenantRollout("tenant-default");
    expect(other.focusSessions).toBe(false);
    expect(other.focusIosShields).toBe(false);
    expect(other.focusAndroidPinning).toBe(false);

    // Individual platform kill switches clamp only their respective tier.
    process.env.AIVO_KILL_FOCUS_IOS_SHIELDS = "1";
    __resetWebTenantFlagCacheForTests();
    const iosKilled = await resolveFocusTenantRollout("tenant-pilot");
    expect(iosKilled.focusSessions).toBe(true);
    expect(iosKilled.focusIosShields).toBe(false);
    expect(iosKilled.focusAndroidPinning).toBe(true);

    // Global Focus kill switch disables all Focus starts and native tiers immediately.
    process.env.AIVO_KILL_FOCUS = "1";
    __resetWebTenantFlagCacheForTests();
    const allKilled = await resolveFocusTenantRollout("tenant-pilot");
    expect(allKilled.globallyKilled).toBe(true);
    expect(allKilled.focusSessions).toBe(false);
    expect(allKilled.focusSessionV2Protocol).toBe(false);
    expect(allKilled.focusIosShields).toBe(false);
    expect(allKilled.focusAndroidPinning).toBe(false);
    expect(allKilled.focusManagedAndroid).toBe(false);
  });
});

describe("Per-platform enforcement tier clamping (iOS, Android Pinning, Managed Android)", () => {
  it("clamps iOS devices to in_app_focus_only + guard_only when focusIosShields is disabled or killed", async () => {
    const { createTestDb } = await import("@/server/db/client");
    const { seed } = await import("@/server/db/seed");
    const s = await import("@/server/db/schema");
    const { applyFocusAddonLifecycle } = await import("@/server/services/billing/focusAddons");
    const { upsertParentFocusPolicy, effectiveFocusPolicyForDevice } = await import("../policy");
    const { mintPairingCode, redeemPairingCode } = await import("../pairing");
    const { startFocusSession } = await import("../sessions");

    const db = await createTestDb();
    await seed(db);
    const parent = { id: "ppl-sarah", role: "parent" as const, tenantId: T };

    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam",
      addOnId: "focus",
      status: "active",
      origin: "stripe",
      externalRef: "sub_ios_clamp",
      currentPeriodEnd: null,
      graceExpiresAt: null,
      cancelAtPeriodEnd: false,
      catalogVersion: "v1",
      effectiveAt: new Date().toISOString(),
    });
    await upsertParentFocusPolicy(db, parent, "liam", {
      enabled: true,
      iosShieldsRequired: true,
      guidedAccess: "recommended",
      requiredCapability: "ios_family_controls",
      reducedProtectionAllowed: "never",
    });

    __setWebTenantFlagLoaderForTests(async () => ({
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: false,
      focusAndroidPinning: true,
      focusManagedAndroid: false,
    }));
    __resetWebTenantFlagCacheForTests();

    const minted = await mintPairingCode(db, parent, "liam");
    const redeemed = await redeemPairingCode(db, {
      code: minted.code,
      report: {
        installationId: "inst-ios-clamp-1",
        model: "iPad Air",
        platform: "ios",
        capabilityReport: {
          platform: "ios",
          managementMode: "ios_unsupervised",
          capability: "ios_family_controls",
          capabilityStatus: "verified",
          isDeviceOwner: false,
          lockTaskModeState: null,
          iosAuthorization: "approved_child",
          guidedAccess: null,
          iosSelection: { apps: 4, categories: 2, domains: 1 },
          appVersion: "4.2.0",
          appBuild: "420",
          osVersion: "18.1",
          aivoosVersion: null,
          securityPatch: null,
          lastFocusTestAt: new Date().toISOString(),
          lastFocusTestPassed: true,
        },
      },
    });
    if ("error" in redeemed) throw new Error(redeemed.error);

    const [iosDevice] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    expect(iosDevice.focusCapability).toBe("in_app_focus_only");

    await db.insert(s.learnerDeviceLinks).values({
      tenantId: T,
      deviceId: iosDevice.id,
      learnerId: "liam",
      state: "active",
    });

    const effective = await effectiveFocusPolicyForDevice(db, iosDevice, { learnerId: "liam" });
    expect(effective).not.toBeNull();
    expect(effective!.effectiveEnforcementTier).toBe("guard_only");
    expect(effective!.config.iosShieldsRequired).toBe(false);
    expect(effective!.config.guidedAccess).toBe("off");
    expect(effective!.config.requiredCapability).toBe("in_app_focus_only");
    expect(effective!.config.reducedProtectionAllowed).toBe("allow");

    // Starting a session on the clamped iOS device records in_app_focus_only rather than FamilyControls shields.
    const started = await startFocusSession(db, iosDevice, {
      protocolVersion: 2,
      clientOperationId: "op-ios-clamp-1",
      learnerId: "liam",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-ios-clamp-1",
      requestedCapability: "ios_family_controls",
      verifiedCapability: "ios_family_controls",
      policyVersion: effective!.version,
      policyChecksum: effective!.checksum,
      startedAt: new Date().toISOString(),
      localDeadline: new Date(Date.now() + 25 * 60_000).toISOString(),
    });
    if ("error" in started) throw new Error(started.error);
    expect(started.session.requestedCapability).toBe("in_app_focus_only");
    expect(started.session.verifiedCapability).toBe("in_app_focus_only");
  });

  it("clamps standard Android devices to in_app_focus_only + guard_only when focusAndroidPinning is false", async () => {
    const { createTestDb } = await import("@/server/db/client");
    const { seed } = await import("@/server/db/seed");
    const s = await import("@/server/db/schema");
    const { applyFocusAddonLifecycle } = await import("@/server/services/billing/focusAddons");
    const { upsertParentFocusPolicy, effectiveFocusPolicyForDevice } = await import("../policy");

    const db = await createTestDb();
    await seed(db);
    const parent = { id: "ppl-sarah", role: "parent" as const, tenantId: T };

    await applyFocusAddonLifecycle(db, T, {
      learnerId: "liam",
      addOnId: "focus",
      status: "active",
      origin: "stripe",
      externalRef: "sub_android_clamp",
      currentPeriodEnd: null,
      graceExpiresAt: null,
      cancelAtPeriodEnd: false,
      catalogVersion: "v1",
      effectiveAt: new Date().toISOString(),
    });
    await upsertParentFocusPolicy(db, parent, "liam", {
      enabled: true,
      screenPinningAllowed: true,
      requiredCapability: "android_screen_pinning",
      reducedProtectionAllowed: "never",
    });

    const [androidByod] = await db
      .insert(s.devices)
      .values({
        tenantId: T,
        name: "Galaxy Tab",
        serial: "BYOD-AND-CLAMP",
        enrollTokenHash: "hash-and-1",
        platform: "android",
        managementMode: "android_unmanaged",
        mdmProvider: "none",
      })
      .returning();
    await db.insert(s.learnerDeviceLinks).values({
      tenantId: T,
      deviceId: androidByod.id,
      learnerId: "liam",
      state: "active",
    });

    __setWebTenantFlagLoaderForTests(async () => ({
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: true,
      focusAndroidPinning: false,
      focusManagedAndroid: false,
    }));
    __resetWebTenantFlagCacheForTests();

    const effective = await effectiveFocusPolicyForDevice(db, androidByod, { learnerId: "liam" });
    expect(effective).not.toBeNull();
    expect(effective!.effectiveEnforcementTier).toBe("guard_only");
    expect(effective!.config.screenPinningAllowed).toBe(false);
    expect(effective!.config.requiredCapability).toBe("in_app_focus_only");
    expect(effective!.config.reducedProtectionAllowed).toBe("allow");
  });

  it("refuses Managed Android provisioning & lock-task commands when focusManagedAndroid is false, and releases locked devices on sync", async () => {
    const { getDb } = await import("@/server/db/client");
    const s = await import("@/server/db/schema");
    const { hashEnrollToken } = await import("@/server/services/devices/policy");
    const { sealSession } = await import("@/lib/auth/cookie-crypto");
    const { POST: enrollPOST } = await import("@/app/api/devices/focus/enroll/route");
    const { POST: syncPOST } = await import("@/app/api/devices/focus/sync/route");
    const { startFocusSession } = await import("../sessions");

    const db = await getDb();
    currentCookie = await sealSession({
      userId: "ppl-okafor",
      role: "district_admin",
      tenantId: T,
    });

    // 1. Minting managed Android enrollment is refused with 403 MANAGED_ANDROID_DISABLED when flag is false.
    __setWebTenantFlagLoaderForTests(async () => ({
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: true,
      focusAndroidPinning: true,
      focusManagedAndroid: false,
    }));
    __resetWebTenantFlagCacheForTests();

    const blockedMint = await enrollPOST(
      new Request("http://localhost/api/devices/focus/enroll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "mint", name: "Classroom Android" }),
      }),
    );
    expect(blockedMint.status).toBe(403);
    const blockedBody = (await blockedMint.json()) as { error?: { code: string } };
    expect(blockedBody.error?.code).toBe("MANAGED_ANDROID_DISABLED");

    // 2. Enable focusManagedAndroid -> mint + redeem succeed; then kill focusManagedAndroid -> sync clamps & releases!
    __setWebTenantFlagLoaderForTests(async () => ({
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: true,
      focusAndroidPinning: true,
      focusManagedAndroid: true,
    }));
    __resetWebTenantFlagCacheForTests();

    const okMint = await enrollPOST(
      new Request("http://localhost/api/devices/focus/enroll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ action: "mint", name: "Classroom Android" }),
      }),
    );
    expect(okMint.status).toBe(200);
    const mintedData = (
      (await okMint.json()) as {
        data: { code: string; provisioning: { payload: Record<string, unknown> } };
      }
    ).data;
    // The provisioning QR tells the tablet to redeem this code at the Focus
    // door (the code row itself carries no kind).
    expect(
      (mintedData.provisioning.payload["android.app.extra.PROVISIONING_ADMIN_EXTRAS_BUNDLE"] as Record<string, unknown>)
        .aivoEnrollmentKind,
    ).toBe("focus_managed_android");

    const okRedeem = await enrollPOST(
      new Request("http://localhost/api/devices/focus/enroll", {
        method: "POST",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({
          action: "redeem",
          code: mintedData.code,
          serial: `MGD-AND-${Date.now()}`,
          model: "Lenovo Tab M10",
          isDeviceOwner: true,
        }),
      }),
    );
    expect(okRedeem.status).toBe(200);
    const redeemed = ((await okRedeem.json()) as {
      data: { deviceId: string; deviceToken: string; capability: string };
    }).data;
    expect(redeemed.capability).toBe("managed_android_lock_task");

    // Queue a lock command and a benign refresh_policy command on the managed Android device.
    const [lockCmd, safeCmd] = await db
      .insert(s.deviceCommands)
      .values([
        {
          tenantId: T,
          deviceId: redeemed.deviceId,
          command: "android_lock_task",
          bridge: "agent",
          status: "queued",
        },
        {
          tenantId: T,
          deviceId: redeemed.deviceId,
          command: "refresh_policy",
          bridge: "agent",
          status: "queued",
        },
      ])
      .returning();

    // Disable focusManagedAndroid via tenant flag -> refused (audit reason managed_android_disabled); then activate kill switch -> refused (kill_switch).
    __setWebTenantFlagLoaderForTests(async () => ({
      focusSessions: true,
      focusSessionV2Protocol: true,
      focusIosShields: true,
      focusAndroidPinning: true,
      focusManagedAndroid: false,
    }));
    __resetWebTenantFlagCacheForTests();

    const [managedRow] = await db.select().from(s.devices).where(eq(s.devices.id, redeemed.deviceId));
    expect(managedRow.enrollTokenHash).toBe(hashEnrollToken(redeemed.deviceToken));
    const flagRefusedStart = await startFocusSession(db, managedRow, {
      protocolVersion: 2,
      clientOperationId: "op-mgd-refused-flag",
      learnerId: "noah",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-mgd-1",
      requestedCapability: "managed_android_lock_task",
      verifiedCapability: "managed_android_lock_task",
      policyVersion: 1,
      policyChecksum: "chk",
      startedAt: new Date().toISOString(),
      localDeadline: new Date(Date.now() + 20 * 60_000).toISOString(),
    });
    expect(flagRefusedStart).toEqual({ error: "KILL_SWITCH" });

    process.env.AIVO_KILL_FOCUS_MANAGED_ANDROID = "1";
    __resetWebTenantFlagCacheForTests();

    const refusedStart = await startFocusSession(db, managedRow, {
      protocolVersion: 2,
      clientOperationId: "op-mgd-refused-1",
      learnerId: "noah",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-mgd-2",
      requestedCapability: "managed_android_lock_task",
      verifiedCapability: "managed_android_lock_task",
      policyVersion: 1,
      policyChecksum: "chk",
      startedAt: new Date().toISOString(),
      localDeadline: new Date(Date.now() + 20 * 60_000).toISOString(),
    });
    expect(refusedStart).toEqual({ error: "KILL_SWITCH" });

    // Device sync while reporting LOCK_TASK_MODE_LOCKED clamps to guard_only, cancels lock command, and emits focus_release!
    const syncRes = await syncPOST(
      new Request("http://localhost/api/devices/focus/sync", {
        method: "POST",
        headers: {
          "content-type": "application/json",
          authorization: `Bearer ${redeemed.deviceToken}`,
        },
        body: JSON.stringify({
          protocolVersion: FOCUS_PROTOCOL_VERSION,
          deviceId: redeemed.deviceId,
          capabilityReport: {
            platform: "android",
            managementMode: "android_device_owner",
            capability: "managed_android_lock_task",
            capabilityStatus: "verified",
            isDeviceOwner: true,
            lockTaskModeState: "LOCK_TASK_MODE_LOCKED",
            iosAuthorization: null,
            guidedAccess: null,
            iosSelection: null,
            appVersion: "4.2.0",
            appBuild: "420",
            osVersion: "14",
            aivoosVersion: null,
            securityPatch: null,
            lastFocusTestAt: new Date().toISOString(),
            lastFocusTestPassed: true,
          },
        }),
      }),
    );
    expect(syncRes.status).toBe(200);
    const syncPayload = ((await syncRes.json()) as {
      data: {
        effectiveCapability: string;
        effectiveEnforcementTier: string;
        commands: Array<{ id: string; kind: string; payload?: Record<string, unknown> }>;
        agentCommands: Array<{ id: string; command: string }>;
      };
    }).data;

    expect(syncPayload.effectiveCapability).toBe("in_app_focus_only");
    expect(syncPayload.effectiveEnforcementTier).toBe("guard_only");
    expect(syncPayload.commands.some((c) => c.kind === "focus_release")).toBe(true);
    expect(syncPayload.agentCommands.map((c) => c.command)).toEqual(["refresh_policy"]);

    const [cancelledRow] = await db.select().from(s.deviceCommands).where(eq(s.deviceCommands.id, lockCmd.id));
    expect(cancelledRow.status).toBe("cancelled");
    expect(cancelledRow.detail).toBe("managed_android_disabled");

    const [deliveredSafeRow] = await db.select().from(s.deviceCommands).where(eq(s.deviceCommands.id, safeCmd.id));
    expect(deliveredSafeRow.status).toBe("delivered");
  });
});

describe("Mid-session kill switch & focusSessions=false release idempotency", () => {
  it("blocks NEW session starts under focusSessions=false and AIVO_KILL_FOCUS=1 while keeping replay, settlement, and adult release 100% live", async () => {
    const { createTestDb } = await import("@/server/db/client");
    const { seed } = await import("@/server/db/seed");
    const s = await import("@/server/db/schema");
    const { listPolicies, upsertPolicy, PolicyConfig } = await import("@/server/services/devices/policy");
    const { startFocusSession, settleFocusSession, activeFocusSession } = await import("../sessions");
    const { requestRemoteRelease, deliverReleaseCommands, acknowledgeRelease, verifyRelease } = await import(
      "../release"
    );

    const db = await createTestDb();
    await seed(db);
    const admin = { id: "ppl-okafor", role: "district_admin" as const, tenantId: T };
    const [fleet] = (await listPolicies(db, admin)).filter((p) => p.scope === "fleet");
    await upsertPolicy(
      db,
      admin,
      "fleet",
      PolicyConfig.parse({ ...fleet.config, focus: { enabled: true, maxSessionMinutes: 45 } }),
    );

    const [row] = await db.select().from(s.devices).where(eq(s.devices.serial, "AIVO-0x39c4"));
    await db
      .update(s.devices)
      .set({
        managementMode: "aivo_pad",
        platform: "aivoos",
        mdmProvider: "none",
        enrollmentProvenance: "admin_enrollment",
      })
      .where(eq(s.devices.id, row.id));
    const [pad] = await db.select().from(s.devices).where(eq(s.devices.id, row.id));

    const reqBase = (over: Partial<FocusSessionStartRequest> = {}): FocusSessionStartRequest => ({
      protocolVersion: 2,
      clientOperationId: "op-mid-kill-1",
      learnerId: "noah",
      sessionType: "tutor_lesson",
      sessionRef: "lesson-1",
      requestedCapability: "aivoos_verified",
      verifiedCapability: "aivoos_verified",
      policyVersion: 2,
      policyChecksum: "chk-1",
      startedAt: new Date().toISOString(),
      localDeadline: new Date(Date.now() + 30 * 60_000).toISOString(),
      ...over,
    });

    // Start session while Focus is live.
    const started = await startFocusSession(db, pad, reqBase());
    if ("error" in started) throw new Error(started.error);

    // Disable tenant focusSessions first -> new start fails closed (KILL_SWITCH -> 409 FOCUS_UNAVAILABLE at HTTP layer).
    __setWebTenantFlagLoaderForTests(async () => ({
      focusSessions: false,
      focusSessionV2Protocol: true,
      focusIosShields: false,
      focusAndroidPinning: false,
      focusManagedAndroid: false,
    }));
    __resetWebTenantFlagCacheForTests();
    const disabledByFlag = await startFocusSession(db, pad, reqBase({ clientOperationId: "op-mid-flag-off-2" }));
    expect(disabledByFlag).toEqual({ error: "KILL_SWITCH" });

    // Flip break-glass kill switch mid-session -> new start fails with KILL_SWITCH + Blocked audit.
    process.env.AIVO_KILL_FOCUS = "1";
    __resetWebTenantFlagCacheForTests();

    const blockedStart = await startFocusSession(db, pad, reqBase({ clientOperationId: "op-mid-kill-new-2" }));
    expect(blockedStart).toEqual({ error: "KILL_SWITCH" });
    const blockedAudits = await db
      .select()
      .from(s.auditEvents)
      .where(
        and(
          eq(s.auditEvents.tenantId, T),
          eq(s.auditEvents.action, "focus_session_start"),
          eq(s.auditEvents.outcome, "Blocked"),
        ),
      );
    expect(blockedAudits.length).toBeGreaterThanOrEqual(1);

    // 2. Idempotent replay of the already-started operation still succeeds so retrying clients converge.
    const replay = await startFocusSession(db, pad, reqBase());
    if ("error" in replay) throw new Error(replay.error);
    expect(replay.response.replayed).toBe(true);
    expect(replay.response.serverSessionId).toBe(started.response.serverSessionId);

    // 3. Adult remote release + device ack + verification + idempotent repeat ALL succeed while killed!
    const relReq = await requestRemoteRelease(db, admin, { deviceId: pad.id });
    if ("error" in relReq) throw new Error(relReq.error);
    expect(relReq.release.state).toBe("requested");

    const delivered = await deliverReleaseCommands(db, pad);
    expect(delivered).toHaveLength(1);
    expect(delivered[0].id).toBe(relReq.release.id);

    const ack1 = await acknowledgeRelease(db, pad, relReq.release.id);
    if ("error" in ack1) throw new Error(ack1.error);
    expect(ack1.release.state).toBe("device_acknowledged");
    // Idempotent second ack:
    const ack2 = await acknowledgeRelease(db, pad, relReq.release.id);
    if ("error" in ack2) throw new Error(ack2.error);
    expect(ack2.release.state).toBe("device_acknowledged");

    const ver1 = await verifyRelease(db, pad, relReq.release.id, {
      releaseVerified: true,
      releaseEvidence: "released",
      detail: "kiosk_exited",
    });
    if ("error" in ver1) throw new Error(ver1.error);
    expect(ver1.release.state).toBe("completed");

    // Idempotent second verify:
    const ver2 = await verifyRelease(db, pad, relReq.release.id, {
      releaseVerified: true,
      releaseEvidence: "released",
      detail: "kiosk_exited",
    });
    if ("error" in ver2) throw new Error(ver2.error);
    expect(ver2.release.state).toBe("completed");

    // Session is now settled and device is completely unlocked.
    expect(await activeFocusSession(db, pad)).toBeNull();

    // Explicit settleFocusSession call after release is also idempotent under kill switch.
    const settled = await settleFocusSession(db, pad, {
      protocolVersion: 2,
      clientOperationId: "op-mid-kill-1",
      serverSessionId: started.response.serverSessionId,
      outcome: "released",
      reason: "session_end",
      releaseVerified: true,
      releaseEvidence: "released",
      occurredAt: new Date().toISOString(),
      start: null,
    });
    if ("error" in settled) throw new Error(settled.error);
    expect(settled.response.settled).toBe(true);
    expect(settled.response.releaseVerified).toBe(true);
  });
});
