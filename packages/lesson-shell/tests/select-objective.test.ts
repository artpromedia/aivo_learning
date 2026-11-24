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

/**
 * The Grade 1 body-outline objective
 * (`u.social.aivo.self-awareness.1.body-outline-feelings`, skill
 * `casel.g1.self_awareness.body_clues`). The planner hands the shell the
 * skill's CASEL reference ("Self-Awareness") as its standard code, which is
 * also the display code of Harmony's "Inside weather" entry lesson. The
 * lesson written for the skill declares it and is served first; no rollout
 * gate and no generation is involved.
 */
describe("selectLesson for the Harmony Grade 1 body-clues skill and its neighbours", () => {
  const harmony: TutorAdaptationProfile = { ...adaptation, tutorSlug: "harmony", subject: "Social-Emotional Learning", gradeLevel: "1", targetGradeLevel: "1" };
  const BODY_CLUES = { id: "casel.g1.self_awareness.body_clues", title: "Notice body clues for feelings", gradeBand: "1", standardCode: "Self-Awareness" as string | null };
  const CALM_CHOICE = { id: "casel.g1.self_management.calm_choice", title: "Pick a calm-down strategy that fits", gradeBand: "1", standardCode: "Self-Management" as string | null };
  const grade1 = { targetGrade: "1", deliveryLevel: "1" };
  const pick = (targetSkill: typeof BODY_CLUES, extra: Partial<Parameters<typeof selectLesson>[0]> = {}) =>
    selectLesson({
      tutorSlug: "harmony", adaptation: harmony, mode: "lesson", gradeContext: grade1,
      objective: { targetStatus: "validated", targetSkill, bridgeSkills: [] },
      ...extra,
    })!;

  it("generation off, every gate at its default: the exact skill binds the body-clues lesson as its target", () => {
    const r = pick(BODY_CLUES);
    expect(r.template.id).toBe("harmony.body-clues-outline.v1");
    expect(r.context.objectiveBinding).toBe("target");
    expect(r.context.boundSkillId).toBe("casel.g1.self_awareness.body_clues");
    // An authored lesson on the same terms as the other Harmony lessons:
    // not a rollout-gated or practice-only template.
    expect(r.template.scoredLesson).toBeUndefined();
    expect(r.template.studioPractice).toBeUndefined();
    expect(r.template.evidenceRole).toBeUndefined();
  });

  it("the binding is the declared graph id: it holds without a standard code, and with every rollout gate on", () => {
    expect(pick({ ...BODY_CLUES, standardCode: null }).template.id).toBe("harmony.body-clues-outline.v1");
    const gated = pick(BODY_CLUES, { studioPractice: true, scoredLessons: true, teachingPrograms: true });
    expect(gated.template.id).toBe("harmony.body-clues-outline.v1");
    expect(gated.context.objectiveBinding).toBe("target");
  });

  it("a lesson that only shares the competency label is not the first pick for the skill", () => {
    const insideWeather = getTemplatesForTutor("harmony").find((t) => t.id === "harmony.all-tutors.v1")!;
    expect(insideWeather.skillCode).toBe("Self-awareness");
    expect(insideWeather.graphSkillIds).not.toContain("casel.g1.self_awareness.body_clues");
    expect(pick(BODY_CLUES).template.id).not.toBe(insideWeather.id);
  });

  it("the neighbouring Grade 1 skill is not taught by the body-clues lesson as its target", () => {
    const r = pick(CALM_CHOICE);
    expect(r.context.objectiveBinding).toBe("unbound");
    expect(r.template.id).toBe("harmony.big-feelings-small-steps.v1");
    expect(r.context.boundSkillId).toBeUndefined();
  });

  it("the neighbouring skill reaches the body-clues lesson only as a labelled bridge, credited to body clues", () => {
    const r = selectLesson({
      tutorSlug: "harmony", adaptation: harmony, mode: "lesson", gradeContext: grade1,
      objective: { targetStatus: "validated", targetSkill: CALM_CHOICE, bridgeSkills: [BODY_CLUES] },
    })!;
    expect(r.template.id).toBe("harmony.body-clues-outline.v1");
    expect(r.context.objectiveBinding).toBe("bridge");
    expect(r.context.boundSkillId).toBe("casel.g1.self_awareness.body_clues");
  });

  it("every other Harmony binding is what it was", () => {
    const first = (id: string, gradeBand: string, standardCode: string, extra: Partial<Parameters<typeof selectLesson>[0]> = {}) =>
      selectLesson({
        tutorSlug: "harmony", adaptation: harmony, mode: "lesson", gradeContext: { targetGrade: gradeBand, deliveryLevel: gradeBand },
        objective: { targetStatus: "validated", targetSkill: { id, title: id, gradeBand, standardCode }, bridgeSkills: [] },
        ...extra,
      })!;
    const feelings = first("casel.k2.self_awareness.feelings", "K", "Self-Awareness");
    expect([feelings.template.id, feelings.context.objectiveBinding]).toEqual(["harmony.stage-handoff.v1", "target"]);
    const calm = first("casel.k2.self_management.calm", "K", "Self-Management");
    expect([calm.template.id, calm.context.objectiveBinding]).toEqual(["harmony.big-feelings-small-steps.v1", "target"]);
    const checkIn = first("casel.sa.feelings.3", "3", "Self-Awareness");
    expect([checkIn.template.id, checkIn.context.objectiveBinding]).toEqual(["harmony.how-are-you-feeling.v1", "target"]);
    const share = first("casel.k2.relationship.share", "K", "Relationship Skills", { studioPractice: true });
    expect([share.template.id, share.context.objectiveBinding]).toEqual(["harmony.studio-practice.negotiation_table.v1", "target"]);
    const goal = first("aivo.sel.1.daily-goal-card", "1", "Self-Management", { studioPractice: true });
    expect([goal.template.id, goal.context.objectiveBinding]).toEqual(["harmony.studio-practice.goal_plan.v1", "target"]);
  });

  it("the band rotation keeps its first three picks; the body-clues lesson comes after them", () => {
    const recent: string[] = [];
    for (let i = 0; i < 4; i++) {
      const r = selectLesson({ tutorSlug: "harmony", adaptation: harmony, mode: "lesson", gradeContext: grade1, recentTemplateIds: [...recent] })!;
      expect(r.context.objectiveBinding).toBe("no_contract");
      recent.unshift(r.template.id);
    }
    expect(recent.reverse()).toEqual([
      "harmony.big-feelings-small-steps.v1",
      "harmony.stage-handoff.v1",
      "harmony.all-tutors.v1",
      "harmony.body-clues-outline.v1",
    ]);
  });
});
