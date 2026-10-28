import { describe, expect, it } from "vitest";
import {
  EXACT_GRADES,
  GRADES_IN_BAND,
  GRADE_BANDS,
  enrolledGradeLevel,
  normalizeIepAnswer,
  resolveEnrolledGrade,
} from "../exact-grade";

describe("FX05 exact enrolled grade", () => {
  it("offers PreK, K and 1–12 — fourteen exact grades", () => {
    expect(EXACT_GRADES).toEqual(["PreK", "K", "1", "2", "3", "4", "5", "6", "7", "8", "9", "10", "11", "12"]);
  });

  it("forwards every exact grade unchanged, never rounded to a band", () => {
    expect(resolveEnrolledGrade("K")).toEqual({ kind: "exact", gradeLevel: "K" });
    expect(resolveEnrolledGrade("2")).toEqual({ kind: "exact", gradeLevel: "Grade 2" });
    expect(resolveEnrolledGrade("6")).toEqual({ kind: "exact", gradeLevel: "Grade 6" });
    expect(resolveEnrolledGrade("12")).toEqual({ kind: "exact", gradeLevel: "Grade 12" });
    expect(resolveEnrolledGrade("PreK")).toEqual({ kind: "exact", gradeLevel: "PreK" });
    for (const g of EXACT_GRADES) {
      expect(enrolledGradeLevel(g)).toMatch(new RegExp(`(^|\\s)${g}$`));
    }
  });

  it("keeps legacy band codes from older mobile builds, labelled as legacy", () => {
    expect(resolveEnrolledGrade("k2")).toEqual({ kind: "legacy_band", gradeLevel: "Grade 1" });
    expect(resolveEnrolledGrade("g912")).toEqual({ kind: "legacy_band", gradeLevel: "Grade 10" });
  });

  it("rejects unknown grades and reports a missing one", () => {
    expect(resolveEnrolledGrade("13")).toEqual({ kind: "invalid" });
    expect(resolveEnrolledGrade("Grade 6")).toEqual({ kind: "invalid" });
    expect(resolveEnrolledGrade(7)).toEqual({ kind: "invalid" });
    expect(resolveEnrolledGrade(undefined)).toEqual({ kind: "missing" });
    expect(resolveEnrolledGrade("")).toEqual({ kind: "missing" });
  });

  it("every exact grade sits in exactly one not-sure band", () => {
    const all = GRADE_BANDS.flatMap((b) => GRADES_IN_BAND[b]);
    expect([...all].sort()).toEqual([...EXACT_GRADES].sort());
    expect(new Set(all).size).toBe(all.length);
  });

  it("normalizes the IEP answer to yes|no|unsure only", () => {
    expect(normalizeIepAnswer("yes")).toBe("yes");
    expect(normalizeIepAnswer("unsure")).toBe("unsure");
    expect(normalizeIepAnswer("maybe")).toBeUndefined();
    expect(normalizeIepAnswer(undefined)).toBeUndefined();
  });
});
