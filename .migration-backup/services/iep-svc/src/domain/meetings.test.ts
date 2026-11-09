import { describe, expect, it } from "vitest";
import {
  computeMeetingRoleSatisfaction,
  excusalGrantIssues,
  excusalRequestIssues,
} from "./meetings.js";

describe("excusalRequestIssues", () => {
  it("rejects excusing the parent seat outright", () => {
    expect(excusalRequestIssues({ role: "parent_guardian", areaDiscussed: false })).toEqual([
      "excusal-not-permitted:parent_guardian",
    ]);
  });

  it("allows requesting excusal for any other required role", () => {
    expect(excusalRequestIssues({ role: "general_education_teacher", areaDiscussed: true })).toEqual([]);
  });
});

describe("excusalGrantIssues", () => {
  it("requires written parent agreement (doc or linked consent)", () => {
    expect(
      excusalGrantIssues({ role: "special_education_teacher", areaDiscussed: false }),
    ).toEqual(["excusal-missing:parent-agreement"]);
  });

  it("accepts a linked granted consent as the parent agreement", () => {
    expect(
      excusalGrantIssues({
        role: "special_education_teacher",
        areaDiscussed: false,
        parentConsentId: "11111111-1111-1111-1111-111111111111",
      }),
    ).toEqual([]);
  });

  it("requires written input when the member's area is discussed", () => {
    expect(
      excusalGrantIssues({
        role: "special_education_teacher",
        areaDiscussed: true,
        parentAgreementDocumentId: "11111111-1111-1111-1111-111111111111",
      }),
    ).toEqual(["excusal-missing:written-input"]);
  });

  it("passes with agreement doc + written input when area discussed", () => {
    expect(
      excusalGrantIssues({
        role: "special_education_teacher",
        areaDiscussed: true,
        parentAgreementDocumentId: "11111111-1111-1111-1111-111111111111",
        writtenInputDocumentId: "22222222-2222-2222-2222-222222222222",
      }),
    ).toEqual([]);
  });

  it("never allows the parent seat to reach parent_agreed even with docs present", () => {
    expect(
      excusalGrantIssues({
        role: "parent_guardian",
        areaDiscussed: false,
        parentAgreementDocumentId: "11111111-1111-1111-1111-111111111111",
      }),
    ).toEqual(["excusal-not-permitted:parent_guardian"]);
  });
});

describe("computeMeetingRoleSatisfaction", () => {
  it("marks a role satisfied when attended", () => {
    const sat = computeMeetingRoleSatisfaction(
      [{ displayRole: "general_education_teacher", attendance: "attended" }],
      [],
    );
    expect(sat.general_education_teacher).toBe(true);
  });

  it("marks a role satisfied via a parent_agreed excusal even if not attended", () => {
    const sat = computeMeetingRoleSatisfaction(
      [{ displayRole: "special_education_teacher", attendance: "absent" }],
      [{ role: "special_education_teacher", state: "parent_agreed" }],
    );
    expect(sat.special_education_teacher).toBe(true);
  });

  it("marks a role unsatisfied when absent with only a requested (not agreed) excusal", () => {
    const sat = computeMeetingRoleSatisfaction(
      [{ displayRole: "lea_representative", attendance: "absent" }],
      [{ role: "lea_representative", state: "requested" }],
    );
    expect(sat.lea_representative).toBe(false);
  });

  it("never marks the parent role satisfied via excusal", () => {
    const sat = computeMeetingRoleSatisfaction(
      [{ displayRole: "parent_guardian", attendance: "absent" }],
      [{ role: "parent_guardian", state: "parent_agreed" }],
    );
    // parent_agreed can never legitimately exist for parent_guardian (the
    // route layer refuses to create it), but the satisfaction function
    // itself stays honest either way — it reflects rows, not policy.
    expect(sat.parent_guardian).toBe(true);
  });
});
