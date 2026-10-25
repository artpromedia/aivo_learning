/**
 * Grade guard in authored selection (B23, coverage-reality gap 2): the band
 * heuristic may only pick templates whose authored grade span touches the
 * learner's band group — a grade-12 learner never gets a grade-3 lesson, a
 * grade-1 learner never gets a grade-3 lesson, and a tutor with nothing in
 * group returns null so the route can serve the typed "not for your grade
 * yet" state. Objective-first matching and above-grade widening (one band
 * group up) are untouched.
 */
import { describe, it, expect } from "vitest";
import { gradeBandIndex, type GradeBand } from "@aivo/scoring";
import { selectLesson, gradeGuardWindow } from "../src/select.js";
import { getTemplatesForTutor } from "../src/templates/index.js";
import type { DifficultyBand, TutorAdaptationProfile } from "../src/types.js";
import type { TutorKey } from "@aivo/billing-entitlements";

function adaptationFor(tutorSlug: TutorKey, subject: string, gradeLevel: string | null, band: DifficultyBand = "on_grade"): TutorAdaptationProfile {
  return {
    learnerTenantId: "t1",
    tutorSlug,
    subject,
    gradeLevel,
    targetGradeLevel: gradeLevel,
    currentAbilityLevel: band,
    difficultyBand: band,
    masteryBySkill: {},
    confidenceBySkill: {},
    strengths: [],
    needs: [],
    accommodations: [],
    preferredScaffolds: [],
    pacing: "moderate",
    renderProfile: {} as never,
    provenance: { model: { name: "t", version: "1" }, brainStateVersion: null, baselineAssessmentId: null, baselineCompletedAt: null, informantAssessments: [] },
  };
}

describe("selectLesson grade guard", () => {
  it("grade-12 learner with no in-group template → null (honest empty, never grade-3 content)", () => {
    // Sage's catalogue is grade-3 deep scripts plus K-2 entry lessons: nothing in 9-12.
    const r = selectLesson({ tutorSlug: "sage", adaptation: adaptationFor("sage", "Reading & Writing", "12"), mode: "lesson" });
    expect(r).toBeNull();
  });

  it("grade-12 Nova learner gets the in-group HS lesson, not Comparing fractions", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova", "Math", "12"), mode: "lesson" })!;
    expect(r).not.toBeNull();
    expect(r.template.id).toBe("nova.linear-functions.v1");
    expect(gradeBandIndex(r.template.gradeSpan.max)).toBeGreaterThanOrEqual(gradeBandIndex("9"));
  });

  it("a grade-1 learner never receives a grade-3 template, across the whole rotation", () => {
    const recent: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = selectLesson({
        tutorSlug: "nova",
        adaptation: adaptationFor("nova", "Math", "1"),
        mode: "lesson",
        recentTemplateIds: recent.slice(0, 3),
      })!;
      expect(r).not.toBeNull();
      // Everything served sits in the K-2 group.
      expect(gradeBandIndex(r.template.gradeSpan.min)).toBeLessThanOrEqual(gradeBandIndex("2"));
      expect(gradeBandIndex(r.template.gradeSpan.max)).toBeLessThanOrEqual(gradeBandIndex("2"));
      expect(r.template.id).not.toBe("nova.comparing-fractions.v1");
      recent.unshift(r.template.id);
    }
  });

  it("above-grade widening is preserved: a grade-5 above-grade learner reaches the 6-8 band tools", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova", "Math", "5", "above_grade"), mode: "lesson" })!;
    expect(r).not.toBeNull();
    expect(r.template.id).toBe("nova.balance-equations.v1");
  });

  it("above-grade widening stops at the next band group: a grade-1 above-grade learner never gets 6-8 content", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova", "Math", "1", "above_grade"), mode: "lesson" })!;
    expect(r).not.toBeNull();
    expect(gradeBandIndex(r.template.gradeSpan.min)).toBeLessThanOrEqual(gradeBandIndex("5"));
  });

  it("a below-grade DELIVERY widens the window downward: grade 7 delivering at 3 gets 3-5 content as practice", () => {
    const r = selectLesson({
      tutorSlug: "nova",
      adaptation: adaptationFor("nova", "Math", "7", "below_grade"),
      mode: "lesson",
      grade: { enrolled: "7", delivery: "3" },
    })!;
    expect(r).not.toBeNull();
    expect(gradeBandIndex(r.template.gradeSpan.max)).toBeGreaterThanOrEqual(gradeBandIndex("3"));
    expect(r.context.objectiveBinding).toBe("no_contract");
  });

  it("without the delivery widening, grade 7 Nova has nothing in group (balance/coordplot are 6-6 → serve) ", () => {
    // Grade-7 on-grade: window is the 6-8 group; the grade-6 band tools are in group.
    const r = selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova", "Math", "7"), mode: "lesson" })!;
    expect(r).not.toBeNull();
    expect(["nova.balance-equations.v1", "nova.coordinate-plane.v1"]).toContain(r.template.id);
  });

  it("objective match still wins regardless of band (a grade-12 learner bound to 4.MD.C.5 gets the angle lesson)", () => {
    const r = selectLesson({
      tutorSlug: "nova",
      adaptation: adaptationFor("nova", "Math", "12"),
      mode: "lesson",
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.4.MD.C.5", title: "Angle measure", gradeBand: "4", standardCode: "4.MD.C.5" },
        bridgeSkills: [],
      },
    })!;
    expect(r.template.id).toBe("nova.right-angles.v1");
    expect(r.context.objectiveBinding).toBe("target");
  });

  it("no resolvable grade → the guard cannot run and legacy band selection stands", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova", "Math", null), mode: "lesson" })!;
    expect(r).not.toBeNull();
    expect(r.template.id).toBe("nova.comparing-fractions.v1");
  });

  it("homework mode is untouched by the guard", () => {
    const r = selectLesson({ tutorSlug: "nova", adaptation: adaptationFor("nova", "Math", "12"), mode: "homework" })!;
    expect(r.template.tutorSlug).toBe("homework");
  });

  it("every registered template carries a well-formed grade span", () => {
    const tutors: TutorKey[] = ["nova", "sage", "spark", "chrono", "pixel", "echo", "harmony", "atlas", "cadence", "vigor", "lingua", "forge", "compass", "muse"];
    for (const tutor of tutors) {
      for (const t of getTemplatesForTutor(tutor)) {
        expect(gradeBandIndex(t.gradeSpan.min as GradeBand)).toBeGreaterThanOrEqual(0);
        expect(gradeBandIndex(t.gradeSpan.max as GradeBand)).toBeGreaterThanOrEqual(gradeBandIndex(t.gradeSpan.min as GradeBand));
      }
    }
  });

  it("gradeGuardWindow widens down to the delivery group and up one group for above-grade", () => {
    expect(gradeGuardWindow({ enrolled: "7", delivery: "3", difficultyBand: "below_grade" })).toEqual({
      lo: gradeBandIndex("3"),
      hi: gradeBandIndex("8"),
    });
    expect(gradeGuardWindow({ enrolled: "5", difficultyBand: "above_grade" })).toEqual({
      lo: gradeBandIndex("3"),
      hi: gradeBandIndex("8"),
    });
    expect(gradeGuardWindow({ enrolled: "12", difficultyBand: "above_grade" })).toEqual({
      lo: gradeBandIndex("9"),
      hi: gradeBandIndex("12"),
    });
    expect(gradeGuardWindow({ enrolled: null, difficultyBand: "on_grade" })).toBeNull();
  });
});
