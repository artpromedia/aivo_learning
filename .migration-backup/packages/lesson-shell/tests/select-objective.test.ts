/**
 * Objective-first authored selection (Devin mission WS3; review R02):
 * with an instruction-contract objective in hand, selection matches the
 * bound target skill, then a bridge skill, and labels a band-only pick as
 * "unbound" — tutor plus difficulty band is never objective alignment.
 */
import { describe, it, expect } from "vitest";
import { selectLesson } from "../src/select.js";
import { getTemplatesForTutor } from "../src/templates/index.js";
import type { TutorAdaptationProfile } from "../src/types.js";

const adaptation: TutorAdaptationProfile = {
  learnerTenantId: "t1",
  tutorSlug: "nova",
  subject: "Math",
  gradeLevel: "4",
  targetGradeLevel: "4",
  currentAbilityLevel: "on_grade",
  difficultyBand: "on_grade",
  masteryBySkill: {},
  confidenceBySkill: {},
  strengths: [],
  needs: [],
  accommodations: [],
  preferredScaffolds: [],
  pacing: "moderate",
  renderProfile: {
    visualsFirst: false, readAloud: false, chunking: "standard", choiceCount: 4,
    sensoryBreaks: false, reducedMotion: false, highContrast: false, dyslexiaFont: false,
    captions: false, largeText: false, instructionLevel: "standard", encouragementStyle: "warm",
  } as never,
  provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
};

describe("selectLesson with an objective", () => {
  it("binds to a template that teaches the validated target skill", () => {
    const novaAngle = getTemplatesForTutor("nova").find((t) => t.skillCode.startsWith("4.MD.C.5"))!;
    expect(novaAngle).toBeTruthy();
    const r = selectLesson({
      tutorSlug: "nova", adaptation, mode: "lesson",
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.4.MD.C.5", title: "Angle measure", gradeBand: "4", standardCode: "4.MD.C.5" },
        bridgeSkills: [],
      },
    })!;
    expect(r.template.id).toBe(novaAngle.id);
    expect(r.context.objectiveBinding).toBe("target");
  });

  it("BX01: binds via graphSkillIds when the display skillCode cannot match", () => {
    // nova.comparing-fractions declares graphSkillIds ["ccss-math.3.NF.A.1"];
    // its display code "3.NF.d" matches no graph skill.
    const r = selectLesson({
      tutorSlug: "nova", adaptation, mode: "lesson",
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.3.NF.A.1", title: "Understand unit fractions", gradeBand: "3", standardCode: "3.NF.A.1" },
        bridgeSkills: [],
      },
    })!;
    expect(r.context.objectiveBinding).toBe("target");
    expect(r.template.graphSkillIds).toContain("ccss-math.3.NF.A.1");
  });

  it("falls to a bridge template when the target has no authored lesson, and says so", () => {
    const r = selectLesson({
      tutorSlug: "nova", adaptation, mode: "lesson",
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.6.RP.A.2", title: "Unit rate", gradeBand: "6", standardCode: "6.RP.A.2" },
        bridgeSkills: [{ id: "ccss-math.3.NF.A.2", title: "Fractions on a number line", gradeBand: "3", standardCode: "3.NF.A.2" }],
      },
    })!;
    expect(r.context.objectiveBinding).toBe("bridge");
    expect(r.template.skillCode.startsWith("3.NF.A.2")).toBe(true);
  });

  it("labels a band-only pick as unbound when nothing authored teaches the target or a bridge", () => {
    const r = selectLesson({
      tutorSlug: "nova", adaptation, mode: "lesson",
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.8.F.A.1", title: "Functions", gradeBand: "8", standardCode: "8.F.A.1" },
        bridgeSkills: [],
      },
    })!;
    expect(r.context.objectiveBinding).toBe("unbound");
    expect(r.context.rationale).toContain("objective=unbound");
  });

  it("never binds a bridge_only objective's skill as the target", () => {
    const r = selectLesson({
      tutorSlug: "nova", adaptation, mode: "lesson",
      objective: {
        targetStatus: "bridge_only",
        targetSkill: { id: "ccss-math.4.MD.C.5", title: "Angle measure", gradeBand: "4", standardCode: "4.MD.C.5" },
        bridgeSkills: [{ id: "ccss-math.4.MD.C.5", title: "Angle measure", gradeBand: "4", standardCode: "4.MD.C.5" }],
      },
    })!;
    expect(r.context.objectiveBinding).toBe("bridge");
  });

  it("legacy callers without an objective are labelled no_contract", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation, mode: "lesson" })!;
    expect(r.context.objectiveBinding).toBe("no_contract");
  });
});
