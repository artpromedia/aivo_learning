import { describe, expect, it } from "vitest";
import { evaluateFederalBaseline, evaluateMeetingReadiness, type EvaluateVersionInput } from "./evaluate.js";

const REQUIRED_ROLES_ALL_SATISFIED: Record<string, boolean> = {
  parent_guardian: true,
  general_education_teacher: true,
  special_education_teacher: true,
  lea_representative: true,
};

function completeInput(): EvaluateVersionInput {
  return {
    applicability: {
      alternateAssessment: false,
      transitionAge: false,
      ageOfMajorityWindow: false,
      initialActivation: true,
    },
    presentLevels: [{ area: "reading", narrative: "Reads at grade 3 level with support." }],
    goals: [{ id: "g1", objectivesRequired: false, measurementPlanId: "mp1" }],
    objectiveCountByGoalId: {},
    servicePrescriptions: [{ category: "special_education" }, { category: "related_service" }],
    supplementaryAidsCount: 1,
    modificationsCount: 1,
    placement: { nonparticipationExplanation: "Pulled out for reading support 30 min/day." },
    assessmentParticipation: [{ participation: "standard", accommodations: [] }],
    transitionPlan: null,
    ageOfMajorityNoticeIssued: false,
    specialFactors: {
      behaviorConsidered: true,
      lepConsidered: true,
      brailleConsidered: true,
      communicationConsidered: true,
      assistiveTechnologyConsidered: true,
    },
    meetingRoleSatisfied: REQUIRED_ROLES_ALL_SATISFIED,
    meetingType: "annual_review",
    consentStateByKind: { initial_services: "granted" },
  };
}

describe("evaluateFederalBaseline — complete version", () => {
  it("passes every applicable rule", () => {
    const findings = evaluateFederalBaseline(completeInput());
    const failed = findings.filter((f) => !f.passed);
    expect(failed).toEqual([]);
    expect(findings.length).toBeGreaterThan(0);
  });

  it("skips appliesWhen-gated rules when not applicable", () => {
    const findings = evaluateFederalBaseline(completeInput());
    expect(findings.some((f) => f.ruleId === "FB-SEC-TRANSITION-GOALS")).toBe(false);
    expect(findings.some((f) => f.ruleId === "FB-SEC-AOM")).toBe(false);
  });
});

describe("evaluateFederalBaseline — incomplete version", () => {
  it("fails blocking findings with human-readable reasons, never a silent pass", () => {
    const input = completeInput();
    input.presentLevels = [];
    input.goals = [];
    input.placement = null;
    input.meetingRoleSatisfied = { parent_guardian: false };
    input.consentStateByKind = {};

    const findings = evaluateFederalBaseline(input);
    const byId = new Map(findings.map((f) => [f.ruleId, f]));

    expect(byId.get("FB-SEC-PLAAFP")).toMatchObject({ passed: false });
    expect(byId.get("FB-SEC-GOALS")).toMatchObject({ passed: false });
    expect(byId.get("FB-SEC-NONPARTICIPATION")).toMatchObject({ passed: false });
    expect(byId.get("FB-ROLE-PARENT")).toMatchObject({ passed: false });
    expect(byId.get("FB-CONSENT-SERVICES")).toMatchObject({ passed: false });

    for (const f of findings.filter((x) => !x.passed)) {
      expect(typeof f.finding).toBe("string");
      expect(f.finding!.length).toBeGreaterThan(0);
    }
  });

  it("requires transition sections once the learner is transition-age", () => {
    const input = completeInput();
    input.applicability.transitionAge = true;
    input.transitionPlan = null;

    const findings = evaluateFederalBaseline(input);
    const byId = new Map(findings.map((f) => [f.ruleId, f]));
    expect(byId.get("FB-SEC-TRANSITION-ASSESS")).toMatchObject({ passed: false });
    expect(byId.get("FB-SEC-TRANSITION-GOALS")).toMatchObject({ passed: false });
    expect(byId.get("FB-SEC-TRANSITION-SERVICES")).toMatchObject({ passed: false });
  });

  it("requires an alternate-assessment rationale only when alternate assessment is selected", () => {
    const input = completeInput();
    input.applicability.alternateAssessment = true;
    input.assessmentParticipation = [{ participation: "alternate_assessment", accommodations: [] }];

    const findings = evaluateFederalBaseline(input);
    const byId = new Map(findings.map((f) => [f.ruleId, f]));
    expect(byId.get("FB-SEC-ALT-ASSESS")).toMatchObject({ passed: false });

    input.assessmentParticipation[0]!.alternateAssessmentRationale = "Cannot access grade-level standard form.";
    const findings2 = evaluateFederalBaseline(input);
    const byId2 = new Map(findings2.map((f) => [f.ruleId, f]));
    expect(byId2.get("FB-SEC-ALT-ASSESS")).toMatchObject({ passed: true });
  });

  it("skips initial_services consent on a non-initial (annual review) activation", () => {
    const input = completeInput();
    input.applicability.initialActivation = false;
    input.consentStateByKind = {};
    const findings = evaluateFederalBaseline(input);
    expect(findings.some((f) => f.ruleId === "FB-CONSENT-SERVICES")).toBe(false);
  });

  it("requires objectives only for goals that flag objectivesRequired", () => {
    const input = completeInput();
    // FB-SEC-OBJECTIVES only applies to alternate-assessment learners.
    input.applicability.alternateAssessment = true;
    input.assessmentParticipation = [
      { participation: "alternate_assessment", accommodations: [], alternateAssessmentRationale: "Rationale on file." },
    ];
    input.goals = [
      { id: "g1", objectivesRequired: true, measurementPlanId: "mp1" },
      { id: "g2", objectivesRequired: false, measurementPlanId: "mp2" },
    ];
    input.objectiveCountByGoalId = {};

    const findings = evaluateFederalBaseline(input);
    const byId = new Map(findings.map((f) => [f.ruleId, f]));
    expect(byId.get("FB-SEC-OBJECTIVES")).toMatchObject({ passed: false });
  });
});

describe("evaluateMeetingReadiness", () => {
  it("passes every meetingType='*' role rule when all roles are satisfied", () => {
    const findings = evaluateMeetingReadiness("annual_review", {
      parent_guardian: true,
      general_education_teacher: true,
      special_education_teacher: true,
      lea_representative: true,
    });
    expect(findings.every((f) => f.passed)).toBe(true);
    expect(findings.map((f) => f.ruleId).sort()).toEqual(
      ["FB-ROLE-GENED", "FB-ROLE-LEA", "FB-ROLE-PARENT", "FB-ROLE-SPED"].sort(),
    );
  });

  it("fails the parent role when unsatisfied, with a finding naming the role", () => {
    const findings = evaluateMeetingReadiness("annual_review", { parent_guardian: false });
    const parent = findings.find((f) => f.ruleId === "FB-ROLE-PARENT");
    expect(parent?.passed).toBe(false);
    expect(parent?.finding).toMatch(/parent_guardian/);
  });

  it("only applies the eligibility-only interpreter role rule to eligibility meetings", () => {
    const annual = evaluateMeetingReadiness("annual_review", {});
    expect(annual.some((f) => f.ruleId === "FB-ROLE-INTERPRETER")).toBe(false);
    const eligibility = evaluateMeetingReadiness("eligibility", {});
    expect(eligibility.some((f) => f.ruleId === "FB-ROLE-INTERPRETER")).toBe(true);
  });

  it("only applies the transition-only student role rule to transition meetings", () => {
    const annual = evaluateMeetingReadiness("annual_review", {});
    expect(annual.some((f) => f.ruleId === "FB-ROLE-STUDENT-TRANSITION")).toBe(false);
    const transition = evaluateMeetingReadiness("transition", { eligible_student: true });
    const studentRule = transition.find((f) => f.ruleId === "FB-ROLE-STUDENT-TRANSITION");
    expect(studentRule?.passed).toBe(true);
  });
});
