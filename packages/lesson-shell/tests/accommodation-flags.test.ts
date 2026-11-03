/**
 * The renderer's accommodation → RenderProfile flag mapping shares ONE
 * normalization with the support catalogue (@aivo/pedagogy
 * normalizeSupportToken / supportKeyForToken), so a free-text label from
 * evidence ("Read aloud", "Visual schedule") reaches the same flag the
 * required-support plan expects, and the two vocabularies cannot drift.
 */
import { describe, expect, it } from "vitest";
import { SUPPORT_CATALOG, SUPPORT_KEYS } from "@aivo/pedagogy";
import { deriveAdaptationProfile, renderFlagForAccommodation } from "../src/adaptation.js";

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

  it("an unrecognised label sets no flag but stays visible on the profile's accommodations", () => {
    const profile = flagsFor(["Seat near the window"]);
    const baseline = flagsFor([]);
    expect(renderFlagForAccommodation("Seat near the window")).toBeNull();
    expect(profile.renderProfile).toEqual(baseline.renderProfile);
    expect(profile.accommodations).toEqual(["seat_near_the_window"]);
  });
});
