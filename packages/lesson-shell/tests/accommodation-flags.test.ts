/**
 * The renderer's accommodation → RenderProfile flag mapping shares ONE
 * normalization with the support catalogue (@aivo/pedagogy
 * normalizeSupportToken / supportKeyForToken), so a free-text label from
 * evidence ("Read aloud", "Visual schedule") reaches the same flag the
 * required-support plan expects, and the two vocabularies cannot drift.
 */
import { describe, expect, it } from "vitest";
import { requiredRenderFlags, resolveSupportRequirements, SUPPORT_CATALOG, SUPPORT_KEYS } from "@aivo/pedagogy";
import {
  deriveAdaptationProfile,
  renderFlagForAccommodation,
  standardRenderProfile,
  supportProfileAccommodations,
  withRequiredRenderFlags,
} from "../src/adaptation.js";
import { renderProfileSchema, RESPONSE_METHODS } from "../src/types.js";

function flagsFor(accommodations: unknown[]) {
  return deriveAdaptationProfile({
    learnerTenantId: "t",
    tutorSlug: "nova",
    brain: { functioning_level_profile: { level: "STANDARD" }, active_accommodations: accommodations },
  });
}

describe("accommodation render flags (D-H shared normalization)", () => {
  it("free-text labels map to the same flag as their canonical token", () => {
    const cases: Array<[string, string]> = [
      ["Read aloud", "readAloudAuto"],
      ["Text-to-speech", "readAloudAuto"],
      ["read-aloud", "readAloudAuto"],
      ["TTS", "readAloudAuto"],
      ["Visual schedule", "visualsFirst"],
      ["Sensory breaks", "breakReminders"],
      ["One step at a time", "chunking"],
      ["Switch scanning", "switchScan"],
    ];
    for (const [label, flag] of cases) {
      expect(renderFlagForAccommodation(label), label).toBe(flag);
      expect((flagsFor([label]).renderProfile as Record<string, unknown>)[flag], label).toBe(true);
    }
  });

  it("every catalogue token with a render flag reaches that flag in the renderer", () => {
    for (const key of SUPPORT_KEYS) {
      const def = SUPPORT_CATALOG[key];
      if (!def.renderFlag) continue;
      for (const token of def.tokens) expect(renderFlagForAccommodation(token), token).toBe(def.renderFlag);
    }
  });

  it("D-I: response_mode_flexibility turns on the voice-input route, and a required one survives a profile that had it off", () => {
    expect(renderFlagForAccommodation("response_mode_flexibility")).toBe("voiceSupport");
    expect(flagsFor(["response_mode_flexibility"]).renderProfile.voiceSupport).toBe(true);
    const off = { ...standardRenderProfile(), voiceSupport: false };
    const supports = resolveSupportRequirements({
      governingProfileStatus: "approved",
      required: [{ token: "response_mode_flexibility", authority: "parent" }],
      measuredConstructs: [],
      offeredResponseMethods: RESPONSE_METHODS,
    });
    const rendered = withRequiredRenderFlags(off, requiredRenderFlags(supports));
    expect(rendered.voiceSupport).toBe(true);
    // Learner-safe: no new chip vocabulary, nothing else switched on.
    expect(rendered).toEqual({ ...off, voiceSupport: true });
  });

  it("an unrecognised label sets no flag but stays visible on the profile's accommodations", () => {
    const profile = flagsFor(["Seat near the window"]);
    const baseline = flagsFor([]);
    expect(renderFlagForAccommodation("Seat near the window")).toBeNull();
    expect(profile.renderProfile).toEqual(baseline.renderProfile);
    expect(profile.accommodations).toEqual(["seat_near_the_window"]);
  });

  it("B6.7: projects regulation.supports first_then and visual_timer onto RenderProfile and schema-parses cleanly", () => {
    const supportProfile = { regulation: { supports: ["first_then", "visual_timer"] } } as never;
    expect(supportProfileAccommodations(supportProfile)).toEqual(["first_then", "visual_timer"]);
    const derived = deriveAdaptationProfile({
      learnerTenantId: "t",
      tutorSlug: "nova",
      brain: null,
      supportProfile,
    });
    expect(derived.accommodations).toEqual(["first_then", "visual_timer"]);
    const parsed = renderProfileSchema.parse(derived.renderProfile);
    expect(parsed.firstThen).toBe(true);
    expect(parsed.visualTimer).toBe(true);
    expect(parsed.supports).toContain("First-then strip");
    expect(parsed.supports).toContain("Visual timer");

    const omitted = deriveAdaptationProfile({
      learnerTenantId: "t",
      tutorSlug: "nova",
      brain: null,
      supportProfile: { regulation: { supports: [] } } as never,
    });
    const parsedOmitted = renderProfileSchema.parse(omitted.renderProfile);
    expect(parsedOmitted.firstThen).toBeUndefined();
    expect(parsedOmitted.visualTimer).toBeUndefined();
  });
});
