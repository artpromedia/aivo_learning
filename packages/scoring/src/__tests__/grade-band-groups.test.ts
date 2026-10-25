/**
 * B23: PRE_K normalization (coverage-reality gap 4) and the band-group
 * vocabulary the grade guard and tutor-svc pack resolution are built on,
 * plus Harmony's subject alias (gap 3).
 */
import { describe, it, expect } from "vitest";
import {
  GRADE_BAND_GROUPS,
  canonicalSubjectKey,
  gradeBandGroupBounds,
  gradeBandGroupIndex,
  gradeBandIndex,
  normalizeExtendedGradeBand,
  normalizeGradeBand,
  sameGradeBandGroup,
  umbrellaSubjectKeys,
} from "../delivery-level.js";

describe("normalizeGradeBand accepts the platform's own PreK spellings", () => {
  it.each(["PRE_K", "pre_k", "PreK", "prek", "Pre-K", "PK", "pk", "preschool", "Pre K"])(
    "%s → K",
    (raw) => {
      expect(normalizeGradeBand(raw)).toBe("K");
    },
  );

  it("still parses the existing vocabulary and refuses garbage", () => {
    expect(normalizeGradeBand("Grade 3")).toBe("3");
    expect(normalizeGradeBand("12")).toBe("12");
    expect(normalizeGradeBand("ADULT")).toBeNull();
    expect(normalizeGradeBand("")).toBeNull();
  });

  it("the lossless extended normalization keeps PRE_K as itself", () => {
    expect(normalizeExtendedGradeBand("PRE_K")).toBe("PRE_K");
    expect(normalizeExtendedGradeBand("pk")).toBe("PRE_K");
  });
});

describe("band groups", () => {
  it("covers the whole K-12 ladder exactly once", () => {
    const all = GRADE_BAND_GROUPS.flat();
    expect(all).toEqual(["K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  });

  it("group index and bounds", () => {
    expect(gradeBandGroupIndex("K")).toBe(0);
    expect(gradeBandGroupIndex("4")).toBe(1);
    expect(gradeBandGroupIndex("7")).toBe(2);
    expect(gradeBandGroupIndex("12")).toBe(3);
    expect(gradeBandGroupBounds("4")).toEqual({ lo: gradeBandIndex("3"), hi: gradeBandIndex("5") });
    expect(gradeBandGroupBounds("10")).toEqual({ lo: gradeBandIndex("9"), hi: gradeBandIndex("12") });
  });

  it("sameGradeBandGroup", () => {
    expect(sameGradeBandGroup("K", "2")).toBe(true);
    expect(sameGradeBandGroup("2", "3")).toBe(false);
    expect(sameGradeBandGroup("9", "12")).toBe(true);
  });
});

describe("Harmony's registry subject maps to the persisted SEL key", () => {
  it("canonicalSubjectKey('Feelings & SEL') → social (the key the SEL graphs and delivery_levels rows use)", () => {
    expect(canonicalSubjectKey("Feelings & SEL")).toBe("social");
    expect(canonicalSubjectKey("feelings and sel")).toBe("social");
    expect(umbrellaSubjectKeys("Feelings & SEL")).toEqual(["social"]);
  });
});
