import { describe, expect, it } from "vitest";
import {
  ADDON_GRANTING_STATUSES,
  ADDON_SUBSCRIPTION_STATUSES,
  capabilityMayClaimDeviceLock,
  capabilityTruthTier,
  DEVICE_COMMAND_STATES,
  DEVICE_PAIRING_STATES,
  DEFAULT_FOCUS_POLICY,
  FOCUS_CAPABILITIES,
  FOCUS_ENTITLEMENT_DENIED,
  FOCUS_ENTITLEMENT_DISPLAY_STATES,
  FOCUS_POLICY_LIMITS,
  FOCUS_PROTOCOL_VERSION,
  FOCUS_RELEASE_COMMAND_STATES,
  FOCUS_SESSION_PROTECTED_STATES,
  FOCUS_SESSION_STATES,
  FOCUS_SESSION_TRANSITIONS,
  isFocusSessionTransitionAllowed,
  PROTECTED_SESSION_TYPES,
} from "./index.js";

describe("capability truth matrix", () => {
  it("declares the 8 distinct capabilities — never one boolean", () => {
    expect(FOCUS_CAPABILITIES).toHaveLength(8);
    expect(new Set(FOCUS_CAPABILITIES).size).toBe(8);
  });

  it('only verified lock-task tiers may claim "Device locked"', () => {
    expect(capabilityMayClaimDeviceLock("aivoos_verified")).toBe(true);
    expect(capabilityMayClaimDeviceLock("managed_android_lock_task")).toBe(true);
    expect(capabilityMayClaimDeviceLock("ios_supervised_single_app")).toBe(true);
    // Screen pinning is exitable; Family Controls only shields; guard-only
    // protects AIVO itself — none of them are a device lock.
    expect(capabilityMayClaimDeviceLock("android_screen_pinning")).toBe(false);
    expect(capabilityMayClaimDeviceLock("ios_family_controls")).toBe(false);
    expect(capabilityMayClaimDeviceLock("ios_family_controls_guided_access")).toBe(false);
    expect(capabilityMayClaimDeviceLock("in_app_focus_only")).toBe(false);
    expect(capabilityMayClaimDeviceLock("unavailable")).toBe(false);
  });

  it("maps every capability to a design truth tier (unavailable = null)", () => {
    expect(capabilityTruthTier("aivoos_verified")).toBe(1);
    expect(capabilityTruthTier("android_screen_pinning")).toBe(3);
    expect(capabilityTruthTier("ios_family_controls")).toBe(4);
    expect(capabilityTruthTier("in_app_focus_only")).toBe(5);
    expect(capabilityTruthTier("unavailable")).toBeNull();
  });
});

describe("focus session state machine", () => {
  it("declares all 20 states exactly once", () => {
    expect(FOCUS_SESSION_STATES).toHaveLength(20);
    expect(new Set(FOCUS_SESSION_STATES).size).toBe(20);
  });

  it("every state has a transition entry and every target is a real state", () => {
    for (const state of FOCUS_SESSION_STATES) {
      const targets = FOCUS_SESSION_TRANSITIONS[state];
      expect(targets, `missing transitions for ${state}`).toBeDefined();
      for (const t of targets) {
        expect(FOCUS_SESSION_STATES).toContain(t);
      }
    }
  });

  it("active full protection is reachable only through platform_verified → registering_server", () => {
    const into = Object.entries(FOCUS_SESSION_TRANSITIONS)
      .filter(([, targets]) => (targets as readonly string[]).includes("active"))
      .map(([from]) => from);
    expect(into.sort()).toEqual(["break", "degraded", "registering_server", "release_requested"].sort());
    expect(isFocusSessionTransitionAllowed("engaging_platform_protection", "active")).toBe(false);
    expect(isFocusSessionTransitionAllowed("awaiting_platform_confirmation", "active")).toBe(false);
  });

  it("release errors are never swallowed — verification failure is a modeled state", () => {
    expect(isFocusSessionTransitionAllowed("releasing_platform", "release_verification_failed")).toBe(true);
    expect(isFocusSessionTransitionAllowed("release_verification_failed", "quarantined")).toBe(true);
  });

  it("expiry can always release platform protection (no stranded learner)", () => {
    for (const state of FOCUS_SESSION_PROTECTED_STATES) {
      const canExpire =
        isFocusSessionTransitionAllowed(state, "expired") ||
        isFocusSessionTransitionAllowed(state, "releasing_platform");
      expect(canExpire, `${state} must reach expiry/release`).toBe(true);
    }
    expect(isFocusSessionTransitionAllowed("expired", "releasing_platform")).toBe(true);
  });

  it("covers the six protected session types", () => {
    expect(PROTECTED_SESSION_TYPES).toHaveLength(6);
  });
});

describe("entitlement", () => {
  it("declares the 20 display states and 10 lifecycle statuses", () => {
    expect(FOCUS_ENTITLEMENT_DISPLAY_STATES).toHaveLength(20);
    expect(new Set(FOCUS_ENTITLEMENT_DISPLAY_STATES).size).toBe(20);
    expect(ADDON_SUBSCRIPTION_STATUSES).toHaveLength(10);
  });

  it("grace and billing retry keep the learner entitled; hold/pause do not", () => {
    expect(ADDON_GRANTING_STATUSES).toContain("grace");
    expect(ADDON_GRANTING_STATUSES).toContain("billing_retry");
    expect(ADDON_GRANTING_STATUSES).not.toContain("on_hold");
    expect(ADDON_GRANTING_STATUSES).not.toContain("paused");
    expect(ADDON_GRANTING_STATUSES).not.toContain("pending");
  });

  it("the default resolution is fail-closed denial", () => {
    expect(FOCUS_ENTITLEMENT_DENIED.granted).toBe(false);
    expect(FOCUS_ENTITLEMENT_DENIED.decision).toBe("denied");
    expect(FOCUS_ENTITLEMENT_DENIED.source).toBe("none");
  });
});

describe("policy defaults", () => {
  it("is off until a parent enables it and never strips accessibility", () => {
    expect(DEFAULT_FOCUS_POLICY.enabled).toBe(false);
    expect(DEFAULT_FOCUS_POLICY.internalGuardRequired).toBe(true);
    expect(DEFAULT_FOCUS_POLICY.accessibilityAllowances.length).toBeGreaterThan(0);
    expect(DEFAULT_FOCUS_POLICY.maxSessionMinutes).toBeGreaterThanOrEqual(
      FOCUS_POLICY_LIMITS.maxSessionMinutes.min,
    );
    expect(DEFAULT_FOCUS_POLICY.maxSessionMinutes).toBeLessThanOrEqual(
      FOCUS_POLICY_LIMITS.maxSessionMinutes.max,
    );
  });
});

describe("protocol + commands", () => {
  it("focus protocol is v2", () => {
    expect(FOCUS_PROTOCOL_VERSION).toBe(2);
  });

  it("command and release lifecycles carry the full truthful vocabulary", () => {
    expect(DEVICE_COMMAND_STATES).toHaveLength(11);
    expect(FOCUS_RELEASE_COMMAND_STATES).toHaveLength(7);
    expect(FOCUS_RELEASE_COMMAND_STATES).toContain("platform_release_verified");
    expect(DEVICE_PAIRING_STATES).toHaveLength(14);
  });
});
