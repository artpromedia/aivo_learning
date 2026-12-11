import { describe, expect, it } from "vitest";
import { resolveEnterpriseFlags } from "../enterprise-flags.js";

describe("experience rollout", () => {
  it("leaves both experiences off by default, including unknown values", () => {
    for (const flags of [{}, { AIVO_FEATURE_LEARNER_EXPERIENCE_V2: "unknown" }]) {
      expect(resolveEnterpriseFlags(flags)).toMatchObject({ adultExperienceV2: false, learnerExperienceV2: false });
    }
  });
  it("can change either experience independently", () => {
    expect(resolveEnterpriseFlags({ AIVO_FEATURE_ADULT_EXPERIENCE_V2: "true" }))
      .toMatchObject({ adultExperienceV2: true, learnerExperienceV2: false });
    expect(resolveEnterpriseFlags({ AIVO_FEATURE_LEARNER_EXPERIENCE_V2: "1" }))
      .toMatchObject({ adultExperienceV2: false, learnerExperienceV2: true });
  });
});
