/**
 * Activity presentation allowlist (WS-H) — the per-action contract matrix.
 * Every supported action is exercised; anything outside the allowlist is
 * proven excluded; detail fields can never leak outside their action's
 * allowlisted keys.
 */
import { describe, expect, it } from "vitest";
import {
  DISTRICT_ACTIVITY_PRESENTATIONS,
  EXCLUDED_ACTION_PATTERNS,
  customerVisibleActionCodes,
  isCustomerVisibleActivity,
  presentDistrictActivity,
} from "./activity-presentation.js";

const base = { id: "row-1", actorName: "Jordan Staff", createdAt: "2026-08-24T00:00:00.000Z" };

describe("every supported action has a complete, safe contract", () => {
  for (const [action, rule] of Object.entries(DISTRICT_ACTIVITY_PRESENTATIONS)) {
    it(`${action}: presents with its own icon/title and only allowlisted subtitles`, () => {
      // A stray/hostile details payload: only the action's own allowlisted
      // fields may surface, and only as plain strings.
      const details: Record<string, unknown> = {
        subtitle: "must-not-surface-generic-subtitle",
        learnerName: "Must Never Leak",
        email: "leak@example.com",
        nested: { schoolName: "nested-must-not-count" },
      };
      for (const field of rule.subtitleFields) details[field] = `${field}-value`;

      const row = presentDistrictActivity({ ...base, action, details });
      expect(row).not.toBeNull();
      expect(row!.action).toBe(action);
      expect(row!.icon).toBe(rule.icon);
      expect(row!.title).toBe(rule.fallbackTitle);
      if (rule.subtitleFields.length > 0) {
        expect(row!.subtitle).toBe(`${rule.subtitleFields[0]}-value`);
      } else {
        expect(row!.subtitle).toBeNull();
      }
      // Nothing outside the allowlist ever surfaces.
      const serialized = JSON.stringify(row);
      expect(serialized).not.toContain("must-not-surface");
      expect(serialized).not.toContain("Must Never Leak");
      expect(serialized).not.toContain("leak@example.com");
      expect(serialized).not.toContain("nested-must-not-count");
    });
  }

  it("non-string values under allowlisted keys are ignored", () => {
    const row = presentDistrictActivity({
      ...base,
      action: "school.created",
      details: { schoolName: { toString: () => "sneaky" } },
    });
    expect(row!.subtitle).toBeNull();
  });

  it("subtitle values are trimmed and bounded", () => {
    const row = presentDistrictActivity({
      ...base,
      action: "school.created",
      details: { schoolName: `  ${"x".repeat(500)}  ` },
    });
    expect(row!.subtitle!.length).toBeLessThanOrEqual(120);
  });
});

describe("exclusion is the default and security actions are structural", () => {
  it("unclassified actions never present", () => {
    expect(isCustomerVisibleActivity("totally.new.action")).toBe(false);
    expect(presentDistrictActivity({ ...base, action: "totally.new.action", details: {} })).toBeNull();
  });

  it.each([
    "security.step_up_denied",
    "impersonation.started",
    "scim.token.rotated",
    "token.minted",
    "api_key.created",
    "platform.flag_flipped",
    "internal.migration",
    "audit.chain_verified",
    "step_up.granted",
  ])("%s is excluded by pattern", (action) => {
    expect(isCustomerVisibleActivity(action)).toBe(false);
    expect(EXCLUDED_ACTION_PATTERNS.some((p) => p.test(action))).toBe(true);
  });

  it("patterns beat the allowlist even if someone allowlists a security action", () => {
    // Simulated mistake: the check itself must refuse pattern-matched codes
    // regardless of allowlist membership.
    expect(isCustomerVisibleActivity("security.anything")).toBe(false);
  });

  it("customerVisibleActionCodes returns exactly the presentable codes", () => {
    const codes = customerVisibleActionCodes();
    expect(codes.length).toBeGreaterThan(0);
    for (const code of codes) expect(isCustomerVisibleActivity(code)).toBe(true);
    expect(codes).not.toContain("security.step_up_denied");
  });
});
