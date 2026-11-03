/**
 * D-B — `TutorAdaptationProfile.masteryBySkill` is keyed by the SUBJECT
 * FAMILY key (`math`, `ela`, …), never by a skill-graph id: both producers
 * (deriveAdaptationProfile here, brain-svc adaptation_profile.py) only know
 * the subject aggregate. A consumer that looked it up by a planned skill id
 * (`ccss-math.…`) always read undefined. `subjectAggregateMastery` is the ONE
 * reader, in the producer's own key space.
 */
import { describe, expect, it } from "vitest";
import { deriveAdaptationProfile, subjectAggregateMastery, subjectFamilyKey } from "../src/adaptation.js";

describe("masteryBySkill key space", () => {
  it("is keyed by the subject family key — a skill-graph id finds nothing", () => {
    const profile = deriveAdaptationProfile({
      learnerTenantId: "t1", tutorSlug: "nova",
      brain: { version: 1, mastery_levels: { math: 0.55 }, functioning_level_profile: { level: "STANDARD" } },
    });
    expect(Object.keys(profile.masteryBySkill)).toEqual([subjectFamilyKey(profile.subject)]);
    expect(profile.masteryBySkill["ccss-math.4.NBT.B.4"]).toBeUndefined();
  });

  it("subjectAggregateMastery reads the producer's key for every tutor subject", () => {
    for (const [tutorSlug, key, value] of [["nova", "math", 0.55], ["sage", "ela", 0.4]] as const) {
      const profile = deriveAdaptationProfile({
        learnerTenantId: "t1", tutorSlug,
        brain: { version: 1, mastery_levels: { [key]: value }, functioning_level_profile: { level: "STANDARD" } },
      });
      expect(subjectAggregateMastery(profile)).toBe(Math.round(value * 100));
    }
  });

  it("is null when the brain carries no subject mastery", () => {
    const profile = deriveAdaptationProfile({ learnerTenantId: "t1", tutorSlug: "nova", brain: null });
    expect(subjectAggregateMastery(profile)).toBeNull();
  });
});
