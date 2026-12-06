/**
 * Special-needs fix CC2 (audit CS1, CS3, CS7): the dyslexia font, low
 * stimulation, haptics and extra hints reach the render profile the client
 * receives, and nothing else about the lesson changes.
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { describe, expect, it } from "vitest";
import { supportKeyForToken } from "@aivo/pedagogy";
import {
  deriveAdaptationProfile,
  renderFlagForAccommodation,
  standardRenderProfile,
  withLearnerRenderSettings,
  type LearnerRenderSettingsInput,
} from "../src/adaptation.js";
import { renderProfileSchema } from "../src/types.js";

const here = path.dirname(fileURLToPath(import.meta.url));
const parity = JSON.parse(
  readFileSync(path.resolve(here, "../../accessibility-contract/fixtures/render-settings-parity.json"), "utf8"),
) as { cases: Array<{ name: string; expected: LearnerRenderSettingsInput }> };

const OFF: LearnerRenderSettingsInput = { dyslexiaFont: false, lowStimulation: false, hapticsEnabled: false, extraHints: false };

describe("accommodation tokens reach the new flags", () => {
  it("dyslexia font is its own flag, not larger text", () => {
    expect(renderFlagForAccommodation("dyslexia_font")).toBe("dyslexiaFont");
    expect(renderFlagForAccommodation("Dyslexia-friendly font")).toBe("dyslexiaFont");
    expect(supportKeyForToken("dyslexia_font")).toBe("dyslexia_font");
    expect(renderFlagForAccommodation("large_text")).toBe("largeText");
  });

  it("low stimulation is its own flag", () => {
    expect(renderFlagForAccommodation("low_stimulation")).toBe("lowStimulation");
    expect(renderFlagForAccommodation("Sensory safe")).toBe("lowStimulation");
    expect(renderFlagForAccommodation("reduced_motion")).toBe("reducedMotion");
  });

  it("a plan token turns the flag on in the derived profile without touching content flags", () => {
    const derived = deriveAdaptationProfile({
      learnerTenantId: "t",
      tutorSlug: "nova",
      brain: { functioning_level_profile: { level: "STANDARD" }, active_accommodations: ["dyslexia_font", "low_stimulation"] },
    }).renderProfile;
    expect(derived.dyslexiaFont).toBe(true);
    expect(derived.lowStimulation).toBe(true);
    expect(derived.largeText).toBe(false);
    expect(derived.reducedChoices).toBe(false);
    expect(derived.simplifiedCopy).toBe(false);
  });
});

describe("withLearnerRenderSettings", () => {
  it("changes nothing when no setting is on", () => {
    const base = standardRenderProfile();
    expect(withLearnerRenderSettings(base, OFF)).toEqual(base);
  });

  it("turns each flag on, low stimulation with calm motion, and adds chips", () => {
    const out = withLearnerRenderSettings(standardRenderProfile(), {
      dyslexiaFont: true,
      lowStimulation: true,
      hapticsEnabled: true,
      extraHints: true,
    });
    expect(out).toMatchObject({ dyslexiaFont: true, lowStimulation: true, reducedMotion: true, hapticsEnabled: true, extraHints: true });
    expect(out.supports).toEqual(expect.arrayContaining(["Easy-read letters", "Quiet screens"]));
    expect(renderProfileSchema.parse(out)).toEqual(out);
  });

  it("never turns a flag off and never changes academic presentation", () => {
    const base = { ...standardRenderProfile(), largeText: true, readAloudAuto: true, lowStimulation: true };
    const out = withLearnerRenderSettings(base, OFF);
    expect(out).toEqual(base);
    const on = withLearnerRenderSettings(base, { ...OFF, dyslexiaFont: true });
    for (const flag of ["largeText", "readAloudAuto", "reducedChoices", "simplifiedCopy", "chunking"] as const) {
      expect(on[flag], flag).toBe(base[flag]);
    }
  });

  it("matches every case of the shared parity fixture", () => {
    expect(parity.cases.length).toBeGreaterThan(0);
    for (const c of parity.cases) {
      const out = withLearnerRenderSettings(standardRenderProfile(), c.expected);
      expect(out.dyslexiaFont === true, c.name).toBe(c.expected.dyslexiaFont);
      expect(out.lowStimulation === true, c.name).toBe(c.expected.lowStimulation);
      expect(out.hapticsEnabled === true, c.name).toBe(c.expected.hapticsEnabled);
      expect(out.extraHints === true, c.name).toBe(c.expected.extraHints);
    }
  });
});

describe("render profile schema", () => {
  it("still parses a profile stored before the new fields existed", () => {
    const { dyslexiaFont, hapticsEnabled, extraHints, lowStimulation, ...old } = standardRenderProfile();
    void dyslexiaFont;
    void hapticsEnabled;
    void extraHints;
    void lowStimulation;
    const parsed = renderProfileSchema.parse(old);
    expect(parsed.dyslexiaFont).toBeUndefined();
    expect(parsed.hapticsEnabled).toBeUndefined();
    expect(parsed.extraHints).toBeUndefined();
  });
});
