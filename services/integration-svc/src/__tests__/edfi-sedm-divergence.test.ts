/**
 * Read-back divergence — Interoperability Plan: "a divergence between an
 * Ed-Fi read-back and the canonical record is a finding, not an auto-fix."
 * No live Ed-Fi environment exists on this branch, so these tests exercise
 * the comparator against synthetic fixtures standing in for a real read-back.
 */
import { describe, expect, it } from "vitest";
import { compareReadBack } from "../connectors/edfi_sedm/divergence.js";
import { mapStudentSpecialEducationProgramAssociation } from "../connectors/edfi_sedm/mapper.js";

const rawPlan = {
  id: "plan-1",
  learnerId: "lrn-1",
  schoolId: "sch-1",
  lifecycleState: "active",
  effectivePeriod: { start: "2025-10-01" },
  annualReviewDue: "2026-09-30",
  eligibilityDecision: { primaryCategory: "Specific Learning Disability" },
};

describe("compareReadBack", () => {
  it("identical documents produce zero findings", () => {
    const { document } = mapStudentSpecialEducationProgramAssociation(rawPlan);
    const findings = compareReadBack("STUDENT_IEP", document, document, "plan-1");
    expect(findings).toEqual([]);
  });

  it("a diverging field produces exactly one readback_divergence finding naming that field", () => {
    const { document: canonical } = mapStudentSpecialEducationProgramAssociation(rawPlan);
    const readBack = {
      ...canonical,
      body: { ...canonical.body, iepReviewDate: "2027-01-01" }, // Ed-Fi env disagrees
    };
    const findings = compareReadBack("STUDENT_IEP", canonical, readBack, "plan-1");
    expect(findings).toHaveLength(1);
    expect(findings[0]).toMatchObject({
      kind: "readback_divergence",
      surface: "STUDENT_IEP",
      sourceId: "plan-1",
      field: "iepReviewDate",
    });
    expect(findings[0]!.detail).toMatch(/never an auto-fix/);
  });

  it("never mutates either input document (read-only comparator)", () => {
    const { document: canonical } = mapStudentSpecialEducationProgramAssociation(rawPlan);
    const before = JSON.stringify(canonical);
    const readBack = { ...canonical, body: { ...canonical.body, beginDate: "1999-01-01" } };
    compareReadBack("STUDENT_IEP", canonical, readBack, "plan-1");
    expect(JSON.stringify(canonical)).toBe(before);
  });

  it("multiple diverging fields each produce their own finding", () => {
    const { document: canonical } = mapStudentSpecialEducationProgramAssociation(rawPlan);
    const readBack = {
      ...canonical,
      body: { ...canonical.body, beginDate: "1999-01-01", ideaEligibility: false },
    };
    const findings = compareReadBack("STUDENT_IEP", canonical, readBack, "plan-1");
    const fields = findings.map((f) => f.field).sort();
    expect(fields).toEqual(["beginDate", "ideaEligibility"]);
  });
});
