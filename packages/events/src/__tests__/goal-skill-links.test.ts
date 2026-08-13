/**
 * Explicit goal/skill-graph link fields on evidence-producer payloads
 * (IMPLEMENTATION_REPORT.md follow-up #5). Additive: both payload types stay
 * valid with `goalLinks` present OR entirely absent, and an absent link never
 * serializes as a present-but-empty key (JSON.stringify drops `undefined`
 * values, matching iep-svc's "absent = unlinked evidence" contract).
 */
import { describe, expect, it } from "vitest";
import type {
  AssessmentEvidencePayload,
  GoalSkillLinks,
  MasteryUpdatedPayload,
} from "../index.js";

describe("GoalSkillLinks", () => {
  it("is optional and additive on AssessmentEvidencePayload", () => {
    const withoutLinks: AssessmentEvidencePayload = {
      learnerId: "lrn-1",
      canonicalSourceType: "teacher_assessments",
      canonicalSourceId: "ta-1",
      respondentUserId: "u-1",
      respondentRole: "teacher",
      relationshipId: "rel-1",
      instrumentVersion: "v1",
      requirementGrade: true,
    };
    expect(withoutLinks.goalLinks).toBeUndefined();
    // Absence must not leak into the wire payload as a present key.
    expect(Object.prototype.hasOwnProperty.call(JSON.parse(JSON.stringify(withoutLinks)), "goalLinks")).toBe(
      false,
    );

    const goalLinks: GoalSkillLinks = {
      goalId: "goal-1",
      skillRefs: [{ skillGraphId: "ela-graph-2026", skillId: "reading.comprehension.inference" }],
    };
    const withLinks: AssessmentEvidencePayload = { ...withoutLinks, goalLinks };
    const roundTripped = JSON.parse(JSON.stringify(withLinks)) as AssessmentEvidencePayload;
    expect(roundTripped.goalLinks).toEqual(goalLinks);
  });

  it("is optional and additive on MasteryUpdatedPayload", () => {
    const withoutLinks: MasteryUpdatedPayload = {
      learnerId: "lrn-1",
      subject: "math",
      skill: "skl-1",
      previousScore: 0.5,
      newScore: 0.7,
      source: "lesson",
    };
    expect(withoutLinks.goalLinks).toBeUndefined();

    const skillOnlyLinks: GoalSkillLinks = {
      skillRefs: [{ skillGraphId: "math-graph-2026", skillId: "math.fractions.equivalence" }],
    };
    const withLinks: MasteryUpdatedPayload = { ...withoutLinks, goalLinks: skillOnlyLinks };
    expect(withLinks.goalLinks?.goalId).toBeUndefined();
    expect(withLinks.goalLinks?.skillRefs).toEqual(skillOnlyLinks.skillRefs);
  });

  it("goalId alone (no skillRefs) is a valid GoalSkillLinks value", () => {
    const goalOnly: GoalSkillLinks = { goalId: "goal-1" };
    expect(goalOnly.skillRefs).toBeUndefined();
  });
});
