/** The local learner row follows identity-svc's canonical grade, name and date of birth. */
import { describe, expect, it } from "vitest";
import { placementPatch, type LocalPlacementRow } from "../canonical-placement-sync";

const row = (over: Partial<LocalPlacementRow> = {}): LocalPlacementRow => ({
  id: "l-1",
  firstName: "Maya",
  lastName: "Okoro",
  grade: "Grade 4",
  dateOfBirth: "2016-03-01",
  gradeSource: "parent_selected",
  gradeSchoolYear: "2026-27",
  gradeRuleVersion: "grade-placement/1",
  gradeNeedsConfirmation: false,
  ...over,
});

describe("placementPatch", () => {
  it("changes nothing when the canonical learner matches", () => {
    expect(
      placementPatch(row(), {
        id: "l-1", name: "Maya Okoro", gradeLevel: "Grade 4", gradeSource: "parent_selected",
        gradeSchoolYear: "2026-27", gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, dateOfBirth: "2016-03-01",
      }),
    ).toEqual({});
  });

  it("copies a changed date of birth and the grade that came with it", () => {
    expect(
      placementPatch(row(), {
        id: "l-1", name: "Maya Okoro", gradeLevel: "Grade 2", gradeSource: "suggested_confirmed",
        gradeSchoolYear: "2026-27", gradeRuleVersion: "grade-placement/1", needsGradeConfirmation: false, dateOfBirth: "2018-06-04",
      }),
    ).toEqual({ grade: "Grade 2", gradeSource: "suggested_confirmed", dateOfBirth: "2018-06-04" });
  });

  it("copies a grade the school-year rollover advanced, and its confirmation flag", () => {
    expect(
      placementPatch(row(), { id: "l-1", gradeLevel: "Grade 5", gradeSchoolYear: "2027-28", needsGradeConfirmation: true }),
    ).toEqual({ grade: "Grade 5", gradeSchoolYear: "2027-28", gradeNeedsConfirmation: true });
  });

  it("copies a renamed learner", () => {
    expect(placementPatch(row(), { id: "l-1", name: "Maya Ada Okoro" })).toEqual({ lastName: "Ada Okoro" });
  });

  it("never clears or guesses: unreadable grade, malformed or absent date, null date", () => {
    expect(placementPatch(row(), { id: "l-1", gradeLevel: "sophomore", gradeSource: "parent_override" })).toEqual({});
    expect(placementPatch(row(), { id: "l-1", dateOfBirth: "04/06/2018" })).toEqual({});
    expect(placementPatch(row(), { id: "l-1", dateOfBirth: null })).toEqual({});
    expect(placementPatch(row(), { id: "l-1" })).toEqual({});
  });

  it("ignores a grade source outside the known set", () => {
    expect(placementPatch(row(), { id: "l-1", gradeLevel: "Grade 4", gradeSource: "made_up" })).toEqual({});
  });
});
