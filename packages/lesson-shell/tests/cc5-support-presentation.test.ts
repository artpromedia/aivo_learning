/**
 * CC5 / CX1 parity: the in-engine adaptation fallback produces what
 * brain-svc's adaptation_profile.py produces (Codex `ff64d51b7`). The cases
 * mirror services/brain-svc/tests/test_adaptation_profile.py:
 *   - a legacy functioning level sets no flag, accommodation or pacing;
 *   - a support profile adds only the access and communication supports it
 *     states, never reduced choices, simplified copy or read-aloud;
 *   - an accommodation whose only source is a level template or a profile
 *     seed is dropped; one another source chose stays.
 * Choice and reading load come from the access plan (pedagogy), not here.
 */
import { describe, expect, it } from "vitest";
import { mayaSupportProfileFixture } from "@aivo/aivo-intelligence-contracts/fixtures";
import { deriveAdaptationProfile, supportProfileAccommodations } from "../src/adaptation.js";

type DeriveInput = Parameters<typeof deriveAdaptationProfile>[0];

function derive(extra: Partial<DeriveInput> = {}) {
  return deriveAdaptationProfile({ learnerTenantId: "t", tutorSlug: "nova", brain: null, ...extra });
}

describe("legacy functioning level", () => {
  it.each(["SUPPORTED", "LOW_VERBAL", "NON_VERBAL", "PRE_SYMBOLIC", "supported"])(
    "%s produces the STANDARD profile",
    (level) => {
      const profile = derive({ brain: { functioning_level_profile: { level } } });
      const standard = derive({ brain: { functioning_level_profile: { level: "STANDARD" } } });
      expect(profile.renderProfile).toEqual(standard.renderProfile);
      expect(profile.accommodations).toEqual(standard.accommodations);
      expect(profile.pacing).toBe(standard.pacing);
      expect(profile.preferredScaffolds).toEqual(standard.preferredScaffolds);
    },
  );
});

describe("support profile", () => {
  it("canonical access axes set only presentation supports", () => {
    const profile = derive({
      supportProfile: {
        access: { inputs: ["switch_1", "eye_gaze", "partner_assisted"] },
        communication: { expressive: ["sign", "aac_text"] },
        sensory: { photosensitive: true },
        regulation: { supports: ["movement_break"] },
      } as never,
    });
    expect(profile.accommodations).toEqual([
      "switch_scanning",
      "eye_gaze",
      "partner_assisted",
      "aac_integration",
      "sign_language",
      "reduced_motion",
      "movement_breaks",
    ]);
    const rp = profile.renderProfile;
    expect(rp.switchScan && rp.reducedMotion && rp.breakReminders).toBe(true);
    expect(rp.simplifiedCopy || rp.readAloudAuto || rp.reducedChoices).toBe(false);
    expect(profile.pacing).toBe("moderate");
  });

  it("the current profile replaces seed-only accommodations from an earlier profile or a level template", () => {
    const result = derive({
      brain: {
        active_accommodations: ["switch_scanning", "simplified_language", "text_to_speech", "extra_time"],
        xai_explanation: {
          accommodation_decisions: [
            { accommodation: "switch_scanning", source: "learner_support_profile" },
            { accommodation: "simplified_language", source: "functioning_level_template" },
            { accommodation: "text_to_speech", source: "functioning_level_template" },
            { accommodation: "extra_time", source: "iep_profile" },
          ],
        },
      },
      supportProfile: { access: { inputs: ["eye_gaze"] }, communication: { expressive: ["sign"] } } as never,
    });
    expect(result.accommodations).toEqual(["extra_time", "eye_gaze", "sign_language"]);
    expect(result.renderProfile.extraWaitTime).toBe(true);
    expect(result.renderProfile.switchScan).toBe(false);
    expect(result.renderProfile.simplifiedCopy).toBe(false);
    expect(result.renderProfile.readAloudAuto).toBe(false);
  });

  it("a non-speaking AAC user placed in math gets AAC support and nothing that lowers demand", () => {
    const p = derive({ brain: { functioning_level_profile: { level: "NON_VERBAL" } }, supportProfile: mayaSupportProfileFixture });
    expect(p.accommodations).toEqual(supportProfileAccommodations(mayaSupportProfileFixture));
    expect(p.accommodations).toContain("aac_integration");
    expect(p.renderProfile.reducedChoices).toBe(false);
    expect(p.renderProfile.simplifiedCopy).toBe(false);
    expect(p.pacing).not.toBe("slow");
  });

  it("an eye-gaze or switch change moves only the access flags", () => {
    const base = derive({ supportProfile: mayaSupportProfileFixture });
    for (const primary of ["eye_gaze", "switch_1", "switch_2", "partner_assisted"] as const) {
      const changed = derive({
        supportProfile: { ...mayaSupportProfileFixture, access: { ...mayaSupportProfileFixture.access, inputs: [primary], primary } },
      });
      for (const key of ["reducedChoices", "simplifiedCopy", "readAloudAuto", "chunking", "largeText"] as const) {
        expect(changed.renderProfile[key], `${primary} ${key}`).toBe(base.renderProfile[key]);
      }
      expect(changed.difficultyBand, primary).toBe(base.difficultyBand);
      expect(changed.pacing, primary).toBe(base.pacing);
    }
  });
});
