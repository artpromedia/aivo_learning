/**
 * The Today Plan's presentation band follows the learner's AGE when a date
 * of birth is on file; the grade rule is the fallback only without one.
 */
import { describe, expect, it } from "vitest";
import { planAgeBand } from "../composer";

describe("adaptive plan composer band", () => {
  it("follows the age when a date of birth is on file", () => {
    // Grade 3 by enrolment, but 7 years old: the younger (K–2 age) presentation.
    expect(planAgeBand({ grade: "3", dateOfBirth: "2019-06-15" }, "2026-11-05")).toBe("younger");
    // Kindergarten by enrolment, but 9 years old: the older presentation.
    expect(planAgeBand({ grade: "K", dateOfBirth: "2017-01-02" }, "2026-11-05")).toBe("older");
  });

  it("falls back to the grade rule only without a date", () => {
    expect(planAgeBand({ grade: "K", dateOfBirth: null }, "2026-11-05")).toBe("younger");
    expect(planAgeBand({ grade: "4" }, "2026-11-05")).toBe("older");
    expect(planAgeBand(undefined, "2026-11-05")).toBe("older");
  });
});
