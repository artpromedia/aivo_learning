import { describe, expect, it } from "vitest";
import { adaptLearnerDetail } from "../family";

const base = { id: "L1", firstName: "Maya", lastName: "", age: 12, gradeBand: "6-8", functioningLevel: 3, hasIep: false };

describe("adaptLearnerDetail — date-of-birth contract fields", () => {
  it("keeps the exact grade and the parent-prompt flags from family-svc", () => {
    const l = adaptLearnerDetail({
      ...base,
      gradeLevel: "Grade 7",
      gradeSource: "suggested_confirmed",
      gradeSchoolYear: "2026-27",
      ageYears: 12,
      ageBand: "g68" as never,
      needsDateOfBirth: true,
      needsGradeConfirmation: false,
      requiresParentConsent: true,
    });
    expect(l).toMatchObject({
      gradeLevel: "Grade 7",
      gradeSource: "suggested_confirmed",
      gradeSchoolYear: "2026-27",
      ageYears: 12,
      needsDateOfBirth: true,
      needsGradeConfirmation: false,
      requiresParentConsent: true,
    });
  });

  it("omits the fields when an older family-svc does not send them", () => {
    const l = adaptLearnerDetail(base);
    expect(l).not.toHaveProperty("gradeLevel");
    expect(l).not.toHaveProperty("needsDateOfBirth");
  });

  it("drops mistyped values instead of guessing", () => {
    const l = adaptLearnerDetail({ ...base, gradeLevel: 7 as never, needsDateOfBirth: "yes" as never });
    expect(l).not.toHaveProperty("gradeLevel");
    expect(l).not.toHaveProperty("needsDateOfBirth");
  });
});
