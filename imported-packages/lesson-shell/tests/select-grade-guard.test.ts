/**
 * B23/C2 — the grade guard on band selection.
 *
 * Band distance is a difficulty heuristic, not grade alignment: without the
 * guard a kindergartner and a senior opening the same tutor got the same
 * grade-3 lesson. With it, the band heuristic may only pick templates whose
 * declared gradeBand span intersects the learner's band group (delivery
 * level widens the group downward; an above_grade adaptation band widens it
 * one group upward), and nothing in group is an honest null, never an
 * off-grade serve. Objective-first matching is never gated.
 */
import { describe, it, expect } from "vitest";
import { parseGradeSpan } from "@aivo/scoring";
import { allowedGradeRange, selectLesson, type SelectInput } from "../src/select.js";
import { getAllTemplates } from "../src/templates/index.js";
import type { TutorAdaptationProfile } from "../src/types.js";

function adaptationFor(
  tutorSlug: TutorAdaptationProfile["tutorSlug"],
  grade: string,
  band: TutorAdaptationProfile["difficultyBand"] = "on_grade",
): TutorAdaptationProfile {
  return {
    learnerTenantId: "t1",
    tutorSlug,
    subject: "Math",
    gradeLevel: grade,
    targetGradeLevel: grade,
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

function select(
  tutorSlug: TutorAdaptationProfile["tutorSlug"],
  grade: string,
  opts: Partial<SelectInput> & { band?: TutorAdaptationProfile["difficultyBand"]; delivery?: string | null } = {},
) {
  const { band = "on_grade", delivery = null, ...rest } = opts;
  return selectLesson({
    tutorSlug,
    adaptation: adaptationFor(tutorSlug, grade, band),
    mode: "lesson",
    gradeContext: { targetGrade: grade, deliveryLevel: delivery },
    ...rest,
  });
}

describe("template gradeBand completeness", () => {
  it("every registered template declares a parseable gradeBand span", () => {
    for (const t of getAllTemplates()) {
      expect(t.gradeBand, `template ${t.id} must declare gradeBand`).toBeTruthy();
      expect(parseGradeSpan(t.gradeBand), `template ${t.id} gradeBand "${t.gradeBand}" must parse`).not.toBeNull();
    }
  });
});

describe("allowedGradeRange", () => {
  it("is the learner's band group on grade", () => {
    expect(allowedGradeRange({ targetGrade: "7", deliveryLevel: null }, "on_grade")).toEqual({ lo: 6, hi: 8 });
    expect(allowedGradeRange({ targetGrade: "K", deliveryLevel: null }, "on_grade")).toEqual({ lo: 0, hi: 2 });
  });

  it("widens downward to the delivery level's group for a below-grade reader", () => {
    expect(allowedGradeRange({ targetGrade: "7", deliveryLevel: "3" }, "below_grade")).toEqual({ lo: 3, hi: 8 });
  });

  it("widens one group upward for an above-grade band, never further", () => {
    expect(allowedGradeRange({ targetGrade: "4", deliveryLevel: null }, "above_grade")).toEqual({ lo: 3, hi: 8 });
    expect(allowedGradeRange({ targetGrade: "11", deliveryLevel: null }, "above_grade")).toEqual({ lo: 9, hi: 12 });
  });

  it("accepts the platform's stored PRE_K spelling (C5)", () => {
    expect(allowedGradeRange({ targetGrade: "PRE_K", deliveryLevel: null }, "on_grade")).toEqual({ lo: 0, hi: 2 });
  });

  it("is null (no guard) when the target grade cannot be resolved", () => {
    expect(allowedGradeRange({ targetGrade: null, deliveryLevel: "3" }, "on_grade")).toBeNull();
    expect(allowedGradeRange(null, "on_grade")).toBeNull();
  });
});

describe("selectLesson grade guard", () => {
  it("a grade-1 learner never receives a grade-3 template", () => {
    const seen = new Set<string>();
    let recent: string[] = [];
    for (let i = 0; i < 6; i++) {
      const r = select("nova", "1", { recentTemplateIds: recent });
      expect(r).not.toBeNull();
      const span = parseGradeSpan(r!.template.gradeBand)!;
      expect(span.lo, `template ${r!.template.id} served to grade 1`).toBeLessThanOrEqual(2);
      seen.add(r!.template.id);
      recent = [r!.template.id, ...recent].slice(0, 3);
    }
    expect(seen.has("nova.comparing-fractions.v1")).toBe(false);
  });

  it("a grade-12 learner with no in-group template gets null, not a grade-3 lesson", () => {
    // Sage's catalogue is grade-3 and K-2 content only — nothing for 9-12.
    expect(select("sage", "12")).toBeNull();
    expect(select("echo", "4")).toBeNull();
  });

  it("a grade-12 Nova learner gets Nova's HS template, labelled unbound practice", () => {
    const r = select("nova", "12", {
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.HSF.BF.B.4", title: "Inverse functions", gradeBand: "12", standardCode: "HSF.BF.B.4" },
        bridgeSkills: [],
      },
    });
    expect(r).not.toBeNull();
    expect(r!.template.id).toBe("nova.linear-functions.v1");
    expect(r!.context.objectiveBinding).toBe("unbound");
  });

  it("a grade-7 learner delivered at 3 may get 3-5 content (downward widening), never K-2", () => {
    const r = select("nova", "7", { band: "below_grade", delivery: "3" });
    expect(r).not.toBeNull();
    const span = parseGradeSpan(r!.template.gradeBand)!;
    // The served span sits inside [3..8]: the delivery band's group down to
    // the target grade's group — never the K-2 handoff lesson.
    expect(span.hi).toBeGreaterThanOrEqual(3);
    expect(span.lo).toBeLessThanOrEqual(8);
    expect(span.hi).toBeGreaterThanOrEqual(3);
    expect(parseGradeSpan(r!.template.gradeBand)!.hi).toBeGreaterThan(2);
  });

  it("above-grade widening is preserved one group up, never two", () => {
    const r = select("nova", "5", { band: "above_grade" });
    expect(r).not.toBeNull();
    const span = parseGradeSpan(r!.template.gradeBand)!;
    // A grade-5 stretch learner may reach 6-8 content (balance equations /
    // coordinate plane) but never the 9-12 linear-functions lesson.
    expect(span.lo).toBeLessThanOrEqual(8);
    expect(span.hi).toBeLessThanOrEqual(8);
    expect(r!.template.id).not.toBe("nova.linear-functions.v1");
  });

  it("objective match still wins regardless of band (the guard never gates it)", () => {
    // The K stage-handoff binding case: a grade-12 learner whose planner
    // target is K.OA.A.5 still gets the K template that teaches it.
    const r = select("nova", "12", {
      objective: {
        targetStatus: "validated",
        targetSkill: { id: "ccss-math.K.OA.A.5", title: "Make 5", gradeBand: "K", standardCode: "K.OA.A.5" },
        bridgeSkills: [],
      },
    });
    expect(r).not.toBeNull();
    expect(r!.template.id).toBe("nova.stage-handoff.v1");
    expect(r!.context.objectiveBinding).toBe("target");
  });

  it("without a grade context the legacy behaviour is unchanged", () => {
    const r = selectLesson({ tutorSlug: "sage", adaptation: adaptationFor("sage", "12"), mode: "lesson" });
    expect(r).not.toBeNull();
  });

  it("homework mode is never gated", () => {
    const r = selectLesson({
      tutorSlug: "sage",
      adaptation: adaptationFor("sage", "12"),
      mode: "homework",
      gradeContext: { targetGrade: "12", deliveryLevel: null },
    });
    expect(r).not.toBeNull();
    expect(r!.template.id).toBe("homework.guided-support.v2");
  });

  it("a grade-7 on-grade Nova learner gets Nova's 6-8 content, not the grade-3 lesson", () => {
    const r = select("nova", "7");
    expect(r).not.toBeNull();
    const span = parseGradeSpan(r!.template.gradeBand)!;
    expect(span.lo).toBeGreaterThanOrEqual(6);
    expect(span.hi).toBeLessThanOrEqual(8);
  });
});
