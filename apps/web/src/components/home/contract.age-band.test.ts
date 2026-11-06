/**
 * The look follows age, content follows grade. A learner whose DTO carries
 * an age band (the BFF derives it from the date of birth) presents in that
 * band; without one, the grade band's register is unchanged.
 */
import { describe, expect, it } from "vitest";
import { ageBandFromGradeBand, presentationAgeBand, presentationCatalogueBand } from "./contract";

describe("presentation age band", () => {
  it("uses the age band from the date of birth when the learner has one", () => {
    // A 14-year-old enrolled in Grade 6 looks like a teenager, not a middle-grade child.
    expect(presentationAgeBand({ ageBand: "g912", gradeBand: "6-8" })).toBe("g912");
    expect(presentationAgeBand({ ageBand: "prek2", gradeBand: "3-5" })).toBe("prek2");
    expect(presentationCatalogueBand({ ageBand: "g912", gradeBand: "6-8" })).toBe("9-12");
  });

  it("keeps the grade band's register when no date of birth is on file", () => {
    for (const gradeBand of ["K-2", "3-5", "6-8", "9-12", "", null]) {
      expect(presentationAgeBand({ ageBand: null, gradeBand })).toBe(ageBandFromGradeBand(gradeBand));
      expect(presentationCatalogueBand({ gradeBand })).toBe(gradeBand ?? null);
    }
    expect(presentationAgeBand(undefined)).toBe(ageBandFromGradeBand(null));
    // An unrecognized band on the wire is not evidence of age.
    expect(presentationAgeBand({ ageBand: "teen", gradeBand: "K-2" })).toBe("prek2");
  });
});
