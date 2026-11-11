/**
 * A studio that composition attached must not lift the lesson above the
 * learner's reading demand (coverage matrix: enforce chrono×3, chrono×4 and
 * cadence×2 were refused once their studios attached).
 */
import { describe, expect, it } from "vitest";
import { extractProseFromLesson, fleschKincaidGrade, READING_DEMAND_TOLERANCE_GRADES } from "@aivo/pedagogy";
import { composeLesson } from "../src/compose.js";
import { withholdStudioAboveReadingDemand } from "../src/teaching-reading-demand.js";
import { getTemplateById } from "../src/templates/index.js";
import type { Lesson, TutorAdaptationProfile } from "../src/types.js";

const measure = (lesson: Lesson) => fleschKincaidGrade(extractProseFromLesson(lesson));

function composed(id: string) {
  const template = getTemplateById(id)!;
  const adaptation = {
    learnerTenantId: "t", tutorSlug: template.tutorSlug, subject: "x", gradeLevel: null, targetGradeLevel: null,
    currentAbilityLevel: "on_grade", difficultyBand: "on_grade", masteryBySkill: {}, confidenceBySkill: {},
    strengths: [], needs: [], accommodations: [], preferredScaffolds: [], pacing: "moderate", renderProfile: {},
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessmentIds: [] },
  } as unknown as TutorAdaptationProfile;
  return composeLesson({ template, adaptation, mode: "lesson" });
}
const decide = (id: string, demandGrade: number | null) => {
  const c = composed(id);
  return { c, decision: withholdStudioAboveReadingDemand({ lesson: c.lesson, attachment: c.teachingAttachment, demandGrade, toleranceGrades: READING_DEMAND_TOLERANCE_GRADES, measure }) };
};

describe("withholdStudioAboveReadingDemand", () => {
  it.each([
    ["chrono.life-long-ago-vs-today.v1", 3],
    ["chrono.life-long-ago-vs-today.v1", 4],
    ["cadence.eight-count-beat.v1", 2],
  ])("%s for a grade %i reader: the studio is what puts the lesson over, so it is withheld", (id, demand) => {
    const { c, decision } = decide(id, demand);
    expect(c.teachingAttachment.status).toBe("attached");
    expect(c.teachingAttachment.path).toBe("segment");
    const limit = demand + READING_DEMAND_TOLERANCE_GRADES;
    // The premise: over with the studio, inside without it.
    expect(decision.measuredWithStudio!).toBeGreaterThan(limit);
    expect(decision.measuredWithoutStudio!).toBeLessThanOrEqual(limit);
    expect(decision.withheld).toBe(true);
    // The lesson is the composed one minus the studio on its teach step: nothing else moved.
    const stepId = c.teachingAttachment.stepId!;
    expect(decision.lesson.steps.map((s) => s.id)).toEqual(c.lesson.steps.map((s) => s.id));
    for (const step of decision.lesson.steps) {
      const before = c.lesson.steps.find((s) => s.id === step.id)!;
      if (step.id === stepId) {
        expect(step.teaching).toBeUndefined();
        const { teaching: _studio, ...rest } = before;
        expect(step).toEqual(rest);
      } else {
        expect(step).toEqual(before);
      }
    }
    expect(measure(decision.lesson)).toBeLessThanOrEqual(limit);
    // The outcome says what happened, with the lesson's identity kept.
    expect(decision.outcome).toMatchObject({
      version: "teaching-attachment/v1", status: "not_attached", reason: "reading_demand_exceeded",
      tutorSlug: c.teachingAttachment.tutorSlug, templateId: id,
      path: null, stepId: null, domain: null, kind: null, modelSkillId: null, modelSource: null,
    });
    expect(decision.outcome.boundSkillId).toBe(c.teachingAttachment.boundSkillId);
  });

  it("keeps the studio for a reader the lesson with it is written for", () => {
    for (const [id, demand] of [["chrono.life-long-ago-vs-today.v1", 6], ["cadence.eight-count-beat.v1", 4], ["cadence.copy-the-beat.v1", 1]] as const) {
      const { c, decision } = decide(id, demand);
      expect(decision.withheld, `${id} at grade ${demand}`).toBe(false);
      expect(decision.lesson).toBe(c.lesson);
      expect(decision.outcome).toBe(c.teachingAttachment);
      expect(decision.measuredWithStudio!).toBeLessThanOrEqual(demand + READING_DEMAND_TOLERANCE_GRADES);
    }
  });

  it("leaves a lesson alone when it is over the line with or without the studio", () => {
    // Moving West reads at about grade 5.4 by itself: for a grade 2 reader the
    // studio is not the difference, so withholding it would hide the problem.
    const { c, decision } = decide("chrono.moving-west.v1", 2);
    expect(decision.measuredWithoutStudio!).toBeGreaterThan(2 + READING_DEMAND_TOLERANCE_GRADES);
    expect(decision.withheld).toBe(false);
    expect(decision.lesson).toBe(c.lesson);
    expect(decision.outcome).toBe(c.teachingAttachment);
  });

  it("does nothing without a reading demand, without an attached studio, or for an authored model", () => {
    const c = composed("chrono.life-long-ago-vs-today.v1");
    const base = { lesson: c.lesson, attachment: c.teachingAttachment, toleranceGrades: READING_DEMAND_TOLERANCE_GRADES, measure };
    for (const demandGrade of [null, Number.NaN]) {
      const d = withholdStudioAboveReadingDemand({ ...base, demandGrade });
      expect(d.withheld).toBe(false);
      expect(d.measuredWithStudio).toBeNull();
    }
    const notAttached = { ...c.teachingAttachment, status: "not_attached" as const, reason: "mapping_missing" as const, path: null, stepId: null };
    expect(withholdStudioAboveReadingDemand({ ...base, attachment: notAttached, demandGrade: 0 }).withheld).toBe(false);
    // An authored step model is part of the reviewed lesson: it is measured with it, never removed here.
    const authored = { ...c.teachingAttachment, modelSource: "authored" as const, reason: "authored_step_model" as const };
    expect(withholdStudioAboveReadingDemand({ ...base, attachment: authored, demandGrade: 0 }).withheld).toBe(false);
    const program = { ...c.teachingAttachment, path: "program" as const };
    expect(withholdStudioAboveReadingDemand({ ...base, attachment: program, demandGrade: 0 }).withheld).toBe(false);
    // An outcome that names a step with no studio on it changes nothing.
    const wrongStep = { ...c.teachingAttachment, stepId: c.lesson.steps.find((s) => !s.teaching)!.id };
    expect(withholdStudioAboveReadingDemand({ ...base, attachment: wrongStep, demandGrade: 0 }).withheld).toBe(false);
  });

  it("a measurement that fails to produce a number never withholds", () => {
    const c = composed("chrono.life-long-ago-vs-today.v1");
    const d = withholdStudioAboveReadingDemand({ lesson: c.lesson, attachment: c.teachingAttachment, demandGrade: 3, toleranceGrades: 1, measure: () => Number.NaN });
    expect(d.withheld).toBe(false);
    let calls = 0;
    const second = withholdStudioAboveReadingDemand({ lesson: c.lesson, attachment: c.teachingAttachment, demandGrade: 3, toleranceGrades: 1, measure: () => (calls++ === 0 ? 9 : Number.NaN) });
    expect(second.withheld).toBe(false);
    expect(second.measuredWithStudio).toBe(9);
  });

  it("uses the tolerance the contract check uses", () => {
    expect(READING_DEMAND_TOLERANCE_GRADES).toBe(1);
  });
});
