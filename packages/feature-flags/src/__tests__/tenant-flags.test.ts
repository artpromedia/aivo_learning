import { describe, expect, it, vi } from "vitest";
import {
  createTenantFlagResolver,
  isValidFlagKey,
  killSwitchEnvVar,
} from "../tenant-flags";

const BASE_ENV = { AIVO_FEATURE_IEP_CANONICAL_CUTOVER: "false" };

describe("createTenantFlagResolver (Sprint B2)", () => {
  it("applies precedence: kill > tenant override > env default", async () => {
    const resolver = createTenantFlagResolver({
      env: {
        ...BASE_ENV,
        AIVO_FEATURE_SIS_SYNC: "true",
        [killSwitchEnvVar("sisSync")]: "1",
      },
      loadOverrides: async () => ({ iepCanonicalCutover: true, lti13: true }),
    });
    const flags = await resolver.resolveForTenant("t1");
    expect(flags.iepCanonicalCutover).toBe(true); // override beats env default(false)
    expect(flags.lti13).toBe(true);
    expect(flags.sisSync).toBe(false); // kill beats env ON
  });

  it("kill switch also defeats an ON tenant override", async () => {
    const resolver = createTenantFlagResolver({
      env: { [killSwitchEnvVar("iepCanonicalCutover")]: "true" },
      loadOverrides: async () => ({ iepCanonicalCutover: true }),
    });
    expect((await resolver.resolveForTenant("t1")).iepCanonicalCutover).toBe(false);
  });

  it("caches per tenant within the TTL and re-loads after invalidate", async () => {
    const loadOverrides = vi.fn(async () => ({ lti13: true }));
    let clock = 0;
    const resolver = createTenantFlagResolver({
      env: {},
      loadOverrides,
      cacheTtlMs: 1_000,
      now: () => clock,
    });
    await resolver.resolveForTenant("t1");
    await resolver.resolveForTenant("t1");
    expect(loadOverrides).toHaveBeenCalledTimes(1);
    clock = 2_000; // TTL expired
    await resolver.resolveForTenant("t1");
    expect(loadOverrides).toHaveBeenCalledTimes(2);
    resolver.invalidate("t1");
    await resolver.resolveForTenant("t1");
    expect(loadOverrides).toHaveBeenCalledTimes(3);
  });

  it("isolates tenants and serves env defaults for anonymous (no tenant)", async () => {
    const resolver = createTenantFlagResolver({
      env: {},
      loadOverrides: async (tenantId) =>
        tenantId === "a" ? { iepCanonicalCutover: true } : null,
    });
    expect((await resolver.resolveForTenant("a")).iepCanonicalCutover).toBe(true);
    expect((await resolver.resolveForTenant("b")).iepCanonicalCutover).toBe(false);
    expect((await resolver.resolveForTenant(null)).iepCanonicalCutover).toBe(false);
  });

  it("degrades to env defaults when the override loader throws", async () => {
    const resolver = createTenantFlagResolver({
      env: { AIVO_FEATURE_LTI_13: "true" },
      loadOverrides: async () => {
        throw new Error("settings store down");
      },
    });
    const flags = await resolver.resolveForTenant("t1");
    expect(flags.lti13).toBe(true);
  });

  it("validates flag keys for override writers", () => {
    expect(isValidFlagKey("selfRegulationHub")).toBe(false);
    expect(isValidFlagKey("focusSessions")).toBe(true);
    expect(isValidFlagKey("iepCanonicalCutover")).toBe(true);
    expect(isValidFlagKey("notARealFlag")).toBe(false);
  });

  describe("iepCanonicalCutover (per-tenant IEP write retirement)", () => {
    it("is OFF for a tenant with no override, ON only for the overridden tenant", async () => {
      const resolver = createTenantFlagResolver({
        env: {},
        loadOverrides: async (tenantId) =>
          tenantId === "cutover-tenant" ? { iepCanonicalCutover: true } : null,
      });
      expect((await resolver.resolveForTenant("cutover-tenant")).iepCanonicalCutover).toBe(true);
      expect((await resolver.resolveForTenant("legacy-tenant")).iepCanonicalCutover).toBe(false);
      expect((await resolver.resolveForTenant(null)).iepCanonicalCutover).toBe(false);
    });

    it("kill switch forces it off even when the tenant override is ON", async () => {
      const resolver = createTenantFlagResolver({
        env: { [killSwitchEnvVar("iepCanonicalCutover")]: "1" },
        loadOverrides: async () => ({ iepCanonicalCutover: true }),
      });
      expect(killSwitchEnvVar("iepCanonicalCutover")).toBe("AIVO_KILL_IEP_CANONICAL_CUTOVER");
      expect((await resolver.resolveForTenant("t1")).iepCanonicalCutover).toBe(false);
    });
  });

  describe("AIVO_KILL_FOCUS (global Focus family kill)", () => {
    it("forces every focus flag off — beating env ON, tenant overrides, and the v2 default", async () => {
      const resolver = createTenantFlagResolver({
        env: {
          AIVO_FEATURE_FOCUS_SESSIONS: "true",
          AIVO_FEATURE_FOCUS_IOS_SHIELDS: "true",
          AIVO_KILL_FOCUS: "1",
        },
        loadOverrides: async () => ({ focusManagedAndroid: true, focusAndroidPinning: true }),
      });
      const flags = await resolver.resolveForTenant("t1");
      expect(flags.focusSessions).toBe(false); // env ON defeated
      expect(flags.focusIosShields).toBe(false); // env ON defeated
      expect(flags.focusManagedAndroid).toBe(false); // override defeated
      expect(flags.focusAndroidPinning).toBe(false); // override defeated
      // v2 acceptance falls back to v1-only: new starts are blocked anyway,
      // and in-flight v2 sessions settle via their idempotent terminal path.
      expect(flags.focusSessionV2Protocol).toBe(false);
    });

    it("does not touch non-focus flags and stays off when unset", async () => {
      const resolver = createTenantFlagResolver({
        env: { AIVO_KILL_FOCUS: "1", AIVO_FEATURE_LTI_13: "true" },
        loadOverrides: async () => ({ iepCanonicalCutover: true }),
      });
      const flags = await resolver.resolveForTenant("t1");
      expect(flags.lti13).toBe(true);
      expect(flags.iepCanonicalCutover).toBe(true);

      const noKill = createTenantFlagResolver({
        env: { AIVO_FEATURE_FOCUS_SESSIONS: "true" },
        loadOverrides: async () => null,
      });
      expect((await noKill.resolveForTenant("t1")).focusSessions).toBe(true);
      expect((await noKill.resolveForTenant("t1")).focusSessionV2Protocol).toBe(true);
    });

    it("per-flag kill still works for a single focus flag (family stays up)", async () => {
      const resolver = createTenantFlagResolver({
        env: {
          AIVO_FEATURE_FOCUS_SESSIONS: "true",
          AIVO_FEATURE_FOCUS_IOS_SHIELDS: "true",
          [killSwitchEnvVar("focusIosShields")]: "1",
        },
        loadOverrides: async () => null,
      });
      const flags = await resolver.resolveForTenant("t1");
      expect(killSwitchEnvVar("focusIosShields")).toBe("AIVO_KILL_FOCUS_IOS_SHIELDS");
      expect(flags.focusIosShields).toBe(false);
      expect(flags.focusSessions).toBe(true);
      expect(flags.focusSessionV2Protocol).toBe(true);
    });
  });
});
