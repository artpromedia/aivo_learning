import { describe, expect, it } from "vitest";
import { ageOn, resolveAgeApplicability } from "./applicability.js";

const base = { today: "2026-11-11", transitionAge: 16, fallback: { hasTransitionPlan: false, ageOfMajorityRecorded: false } };

describe("ageOn", () => {
  it("counts whole years, turning over on the birthday itself", () => {
    expect(ageOn("2010-11-12", "2026-11-11")).toBe(15);
    expect(ageOn("2010-11-11", "2026-11-11")).toBe(16);
    expect(ageOn("2010-02-29", "2026-02-28")).toBe(15);
    expect(ageOn("2010-02-29", "2026-03-01")).toBe(16);
  });
  it("is null for anything that is not a plausible date pair", () => {
    expect(ageOn("not-a-date", "2026-01-01")).toBeNull();
    expect(ageOn("2030-01-01", "2026-01-01")).toBeNull();
    expect(ageOn("2010-13-01", "2026-01-01")).toBeNull();
  });
});

describe("resolveAgeApplicability", () => {
  it("applies the transition requirements when the learner reaches transition age WHILE the version is in force — with no transition plan on the draft", () => {
    // 15 today, turns 16 in March; the version runs through next November.
    const r = resolveAgeApplicability({ ...base, dateOfBirth: "2011-03-01", effectiveStart: "2026-11-15", effectiveEnd: "2027-11-14" });
    expect(r.transitionAge).toEqual({ applies: true, source: "learner_date_of_birth", ageAtEnd: 16, threshold: 16 });
    expect(r.ageOfMajorityWindow.applies).toBe(false);
    expect(r.unknownFacts).toEqual([]);
  });

  it("does not apply them to a younger learner even when a transition plan row happens to exist", () => {
    const r = resolveAgeApplicability({ ...base, dateOfBirth: "2015-06-01", effectiveStart: "2026-11-15", effectiveEnd: "2027-11-14", fallback: { hasTransitionPlan: true, ageOfMajorityRecorded: true } });
    expect(r.transitionAge.applies).toBe(false);
    expect(r.ageOfMajorityWindow.applies).toBe(false);
  });

  it("honours a pack's younger transition age", () => {
    const r = resolveAgeApplicability({ ...base, transitionAge: 14, dateOfBirth: "2012-12-01", effectiveStart: "2026-11-15", effectiveEnd: "2027-11-14" });
    expect(r.transitionAge).toMatchObject({ applies: true, ageAtEnd: 14, threshold: 14 });
  });

  it("opens the age-of-majority window a year before majority", () => {
    const r = resolveAgeApplicability({ ...base, dateOfBirth: "2010-01-10", effectiveStart: "2026-11-15", effectiveEnd: "2027-11-14" });
    expect(r.ageOfMajorityWindow).toMatchObject({ applies: true, ageAtEnd: 17, threshold: 17 });
  });

  it("with no end date an IEP is taken to be in force for a year from its start", () => {
    const r = resolveAgeApplicability({ ...base, dateOfBirth: "2011-10-01", effectiveStart: "2026-11-15", effectiveEnd: null });
    expect(r.evaluatedThrough).toBe("2027-11-15");
    expect(r.transitionAge.applies).toBe(true);
  });

  it("an unknown date of birth is reported as unknown and falls back to the content signal — never to 'does not apply' by default", () => {
    const none = resolveAgeApplicability({ ...base, dateOfBirth: null, effectiveStart: "2026-11-15", effectiveEnd: null });
    expect(none.unknownFacts).toEqual(["learner_date_of_birth"]);
    expect(none.transitionAge).toMatchObject({ applies: false, source: "version_content_fallback", ageAtEnd: null });
    const withPlan = resolveAgeApplicability({ ...base, dateOfBirth: undefined, effectiveStart: null, effectiveEnd: null, fallback: { hasTransitionPlan: true, ageOfMajorityRecorded: true } });
    expect(withPlan.transitionAge.applies).toBe(true);
    expect(withPlan.ageOfMajorityWindow.applies).toBe(true);
  });
});
