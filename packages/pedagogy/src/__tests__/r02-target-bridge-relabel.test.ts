/**
 * R02 reproduction (red-team review, 14 Oct 2026, audited main 3dbbe26e).
 *
 * The pure resolver accepted enrolledGrade=6 and a grade-4 skill
 * (standardCode 4.NF.A.1) with no usable canonical target and returned
 * targetGrade=6 ALONGSIDE the fourth-grade standard and objective: a mixed
 * tuple in which a sixth-grade label decorates a fourth-grade lesson.
 *
 * The contract after the fix: the target grade is still never lowered, but
 * the resolver must say truthfully that the objective it carries is a
 * BELOW-TARGET bridge (`targetStatus: "bridge_only"`), name the grade band
 * the carried objective actually belongs to, and name the remediation. A
 * bridge may be taught; it may never be credited as the grade-6 objective.
 */
import { describe, it, expect } from "vitest";
import { resolveCurriculumTarget } from "../adaptive/curriculum-target.js";

const GRADE4_FRACTIONS = {
  id: "ccss-math.4.NF.A.1",
  title: "Explain equivalent fractions using visual models",
  description: "I can explain why fractions are equivalent using visual fraction models.",
  gradeBand: "4",
  prerequisites: ["ccss-math.3.NF.A.1"],
  frameworkRefs: [{ framework: "CCSS-Math", code: "4.NF.A.1" }],
};

describe("R02 — a lower-grade skill is never relabelled as the higher-grade objective", () => {
  it("enrolledGrade=6 + grade-4 skill + no canonical target → bridge_only, not a validated grade-6 target", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "6",
      skill: GRADE4_FRACTIONS,
      graphTitle: "Mathematics — Grades 1–8 (CCSS-aligned)",
      graphFramework: "CCSS-Math",
    });
    // The never-lower guarantee still holds: the TARGET grade is 6.
    expect(target.targetGrade).toBe("6");
    // …but the resolver no longer claims the grade-4 standard IS the grade-6
    // objective. The carried objective is labelled as the bridge it is.
    expect(target.standardCode).toBe("4.NF.A.1");
    expect(target.objectiveGradeBand).toBe("4");
    expect(target.targetStatus).toBe("bridge_only");
    expect(target.remediation).toBe("pin_canonical_objective_or_sequence_on_grade_skill");
    expect(target.creditsTargetGrade).toBe(false);
  });

  it("an on-grade graph skill with no canonical target is a validated AIVO-default target", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
      graphFramework: "CCSS-Math",
    });
    expect(target.targetStatus).toBe("validated");
    expect(target.objectiveGradeBand).toBe("4");
    expect(target.creditsTargetGrade).toBe(true);
    expect(target.remediation).toBeNull();
  });

  it("a COMPLETE canonical objective at the class grade is validated even when the walked skill is lower", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "6",
      skill: GRADE4_FRACTIONS,
      canonicalTarget: {
        curriculumVersionId: "ver-1",
        unitId: "unit-3",
        unitTitle: "Ratios & unit rates",
        objectiveId: "obj-1",
        objectiveText: "Use ratio reasoning to solve unit-rate problems.",
        standardCodes: ["6.RP.A.2"],
        framework: "CCSS",
        gradeTarget: "6",
        sourceType: "teacher_uploaded_plan",
      },
    });
    expect(target.targetStatus).toBe("validated");
    expect(target.objectiveGradeBand).toBe("6");
    expect(target.creditsTargetGrade).toBe(true);
  });

  it("an authorized modified target credits ITS grade, attributed, never the enrolled grade", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "6",
      skill: GRADE4_FRACTIONS,
      authorizedModifiedTarget: { grade: "4", authorizedBy: "iep" },
    });
    expect(target.targetGrade).toBe("4");
    expect(target.targetStatus).toBe("validated");
    expect(target.creditsTargetGrade).toBe(true);
  });
});
