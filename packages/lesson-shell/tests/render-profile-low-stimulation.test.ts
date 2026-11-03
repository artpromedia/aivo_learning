/**
 * BH-07: `RenderProfile.lowStimulation` is an explicit learner or guardian
 * preference. It is optional, takes true or false as sent, stays ABSENT when
 * not sent (no default injected: absent = not requested, distinct from an
 * explicit `false`), and rejects anything that is not a boolean.
 */
import { describe, expect, it } from "vitest";
import { renderProfileSchema, type RenderProfile } from "../src/index.js";

const base = {
  readAloudAuto: false,
  chunking: false,
  reducedChoices: false,
  largeText: false,
  visualsFirst: false,
  simplifiedCopy: false,
  breakReminders: false,
  confidenceGoal: false,
  voiceSupport: false,
  extraWaitTime: false,
  reducedMotion: false,
  highContrast: false,
  switchScan: false,
  supports: [],
  brainLine: "",
};

describe("renderProfileSchema.lowStimulation", () => {
  it("is optional: a profile without it parses and it stays absent (no default injected)", () => {
    const parsed = renderProfileSchema.parse(base);
    expect("lowStimulation" in parsed).toBe(false);
    expect(parsed.lowStimulation).toBeUndefined();
  });

  it("is not derived from other flags (high contrast, reduced motion, chunking stay independent)", () => {
    const parsed = renderProfileSchema.parse({ ...base, highContrast: true, reducedMotion: true, chunking: true, reducedChoices: true });
    expect("lowStimulation" in parsed).toBe(false);
  });

  it("accepts an explicit true and an explicit false, kept as sent", () => {
    expect(renderProfileSchema.parse({ ...base, lowStimulation: true }).lowStimulation).toBe(true);
    const declined = renderProfileSchema.parse({ ...base, lowStimulation: false });
    expect("lowStimulation" in declined).toBe(true);
    expect(declined.lowStimulation).toBe(false);
  });

  it("rejects a non-boolean", () => {
    for (const bad of ["true", 1, 0, null, {}, ["on"]]) {
      const result = renderProfileSchema.safeParse({ ...base, lowStimulation: bad });
      expect(result.success, `lowStimulation: ${JSON.stringify(bad)}`).toBe(false);
      if (!result.success) expect(result.error.issues[0]?.path).toEqual(["lowStimulation"]);
    }
  });

  it("is typed as an optional boolean on RenderProfile", () => {
    const withPref: RenderProfile = { ...renderProfileSchema.parse(base), lowStimulation: true };
    const withoutPref: RenderProfile = renderProfileSchema.parse(base);
    expect(withPref.lowStimulation).toBe(true);
    expect(withoutPref.lowStimulation).toBeUndefined();
  });
});
