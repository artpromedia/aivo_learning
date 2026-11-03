/**
 * The two resolvers ARE the three-concept separation in code. These tests
 * pin the spec's non-negotiables, including every negative case in §20:
 * low reading access never lowers the curriculum target; AAC never implies
 * low comprehension; diagnosis/functioning level shapes ACCESS, not target.
 */
import { describe, it, expect } from "vitest";
import { resolveAccessLevel } from "../adaptive/access-plan.js";
import { resolveCurriculumTarget } from "../adaptive/curriculum-target.js";

const GRADE4_FRACTIONS = {
  id: "ccss-math.4.NF.A.1",
  title: "Explain equivalent fractions using visual models",
  description: "I can explain why fractions are equivalent using visual fraction models.",
  gradeBand: "4",
  prerequisites: ["ccss-math.3.NF.A.1"],
  frameworkRefs: [{ framework: "CCSS-Math", code: "4.NF.A.1" }],
};

describe("resolveCurriculumTarget — the target is sacred", () => {
  it("anchors to the enrolled grade with the real standard code", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
      graphTitle: "Mathematics — Grades 1–8 (CCSS-aligned)",
      graphFramework: "CCSS-Math",
    });
    expect(target.targetGrade).toBe("4");
    expect(target.standardCode).toBe("4.NF.A.1");
    expect(target.framework).toBe("CCSS-Math");
    expect(target.prerequisiteSkills).toEqual(["ccss-math.3.NF.A.1"]);
    expect(target.curriculumSource).toBe("aivo_default");
  });

  it("B08 probe: an objectiveId WITHOUT its text can never form a mixed tuple", () => {
    // The audited contradiction: the fold passed the fractions objective's
    // ID with a null text (outside the resolver's detail); this function
    // then taught the SKILL's addition content while the canonical claim —
    // unit title, standards, source — stayed attached to the fractions id.
    const ADDITION_SKILL = {
      id: "ccss-math.2.NBT.B.5",
      title: "Add within 100",
      description: "Fluently add within 100.",
      gradeBand: "2",
      frameworkRefs: [{ framework: "CCSS-Math", code: "2.NBT.B.5" }],
    };
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: ADDITION_SKILL,
      canonicalTarget: {
        curriculumVersionId: "v-1",
        unitId: "unit-fractions",
        unitTitle: "Fractions",
        objectiveId: "obj-fractions",
        objectiveText: null, // incomplete: id without its own text
        standardCodes: ["4.NF.A.1"],
        sourceType: "school_curriculum",
        gradeTarget: "4",
      },
    });
    // The incomplete canonical claim is DROPPED entirely — no fractions
    // unit/standard/source may decorate an addition lesson.
    expect(target.curriculumSource).toBe("aivo_default");
    expect(target.unit).not.toBe("Fractions");
    expect(target.standardCode).toBe("2.NBT.B.5");
    expect(target.lessonObjective).toBe("Add within 100");
    // A COMPLETE canonical objective still rules, exactly as before.
    const complete = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: ADDITION_SKILL,
      canonicalTarget: {
        curriculumVersionId: "v-1",
        unitId: "unit-fractions",
        unitTitle: "Fractions",
        objectiveId: "obj-fractions",
        objectiveText: "Explain equivalent fractions using visual models",
        standardCodes: ["4.NF.A.1"],
        sourceType: "school_curriculum",
        gradeTarget: "4",
      },
    });
    expect(complete.lessonObjective).toBe("Explain equivalent fractions using visual models");
    expect(complete.standardCode).toBe("4.NF.A.1");
    expect(complete.curriculumSource).toBe("school_curriculum");
  });

  it("NEGATIVE: there is no input by which access evidence can lower the target", () => {
    // The resolver's input surface has no reading level, no delivery level,
    // no functioning level, no diagnosis — by construction. The only
    // downward path is an explicit authorized modification.
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
    });
    expect(target.targetGrade).toBe("4");
  });

  it("an authorized modified path is honoured and attributed; nothing else moves the grade down", () => {
    const modified = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
      authorizedModifiedTarget: { grade: "2", authorizedBy: "iep" },
    });
    expect(modified.targetGrade).toBe("2");
  });

  it("teacher plan wins the source hierarchy; homeschool next; aivo_default last", () => {
    const teacher = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
      schoolingMode: "homeschool",
      teacherPlan: { title: "Fractions week", standards: ["4.NF.A.1"] },
    });
    expect(teacher.curriculumSource).toBe("teacher_plan");
    const homeschool = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
      schoolingMode: "homeschool",
    });
    expect(homeschool.curriculumSource).toBe("homeschool_curriculum");
  });

  it("a canonical published target is PRESERVED — the graph maps, never replaces", () => {
    // Syllabus-sync WS3: the live resolver's published objective is the
    // target. The walked skill only supplies targetSkillId/prerequisites.
    // BX06: preserved when the walk teaches the objective's MAPPED skill —
    // the objective's skill refs name the walked graph skill (bound).
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "6",
      skill: GRADE4_FRACTIONS, // graph walked to a grade-4 skill…
      graphTitle: "Mathematics — Grades 1–8 (CCSS-aligned)",
      graphFramework: "CCSS-Math",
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
        skillRefs: [GRADE4_FRACTIONS.id],
      },
    });
    // …but WHICH is taught stays the class objective, at the class grade.
    expect(target.lessonObjective).toBe("Use ratio reasoning to solve unit-rate problems.");
    expect(target.unit).toBe("Ratios & unit rates");
    expect(target.standardCode).toBe("6.RP.A.2");
    expect(target.targetGrade).toBe("6");
    expect(target.framework).toBe("CCSS");
    expect(target.curriculumSource).toBe("teacher_plan");
    // The graph's contribution: skill mapping + prerequisite bridge inputs.
    expect(target.targetSkillId).toBe(GRADE4_FRACTIONS.id);
    expect(target.prerequisiteSkills).toEqual(["ccss-math.3.NF.A.1"]);
    expect(target.objectiveBinding?.state).toBe("bound");
    expect(target.objectiveBinding?.objectiveId).toBe("obj-1");
  });

  it("BX06: a walk OUTSIDE the objective's mapped skill never wears the objective", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "6",
      skill: GRADE4_FRACTIONS,
      graphTitle: "Mathematics — Grades 1–8 (CCSS-aligned)",
      graphFramework: "CCSS-Math",
      canonicalTarget: {
        curriculumVersionId: "ver-1",
        unitTitle: "Ratios & unit rates",
        objectiveId: "obj-1",
        objectiveText: "Use ratio reasoning to solve unit-rate problems.",
        standardCodes: ["6.RP.A.2"],
        gradeTarget: "6",
        sourceType: "teacher_uploaded_plan",
        skillRefs: ["math.ratios.unit-rates"],
      },
    });
    expect(target.lessonObjective).toBe(GRADE4_FRACTIONS.title);
    expect(target.targetStatus).not.toBe("validated");
    expect(target.objectiveBinding?.state).toBe("unbound");
    expect(target.objectiveBinding?.reason).toBe("walk_outside_objective");
    expect(target.objectiveBinding?.classClaimAllowed).toBe(false);
  });

  it("an empty canonical target changes nothing (no goal = no claim)", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "4",
      skill: GRADE4_FRACTIONS,
      graphFramework: "CCSS-Math",
      canonicalTarget: { sourceType: "grade_level_fallback" },
    });
    expect(target.lessonObjective).toBe(GRADE4_FRACTIONS.title);
    expect(target.curriculumSource).toBe("aivo_default");
  });

  it("unknown resolver source vocabulary never invents an authority", () => {
    const target = resolveCurriculumTarget({
      subjectId: "Mathematics",
      enrolledGrade: "6",
      skill: GRADE4_FRACTIONS,
      canonicalTarget: {
        objectiveText: "Something published",
        sourceType: "mystery_source",
        gradeTarget: "6",
      },
    });
    expect(target.curriculumSource).toBe("aivo_default");
  });
});

describe("resolveAccessLevel — evidence-based presentation", () => {
  const canonical = {
    subjectKey: "math",
    targetGrade: "4",
    deliveryLevel: "2",
    functioningLevel: "STANDARD",
    baseline: {
      readingDifficulty: true,
      modalityOrder: ["visual", "auditory", "kinesthetic", "reading"],
      frustrationTolerance: "low" as const,
    },
    scaffoldRung: 2,
  };

  it("the canonical learner: grade-2 language, read-aloud, visuals, small steps, frequent breaks", () => {
    const { plan, explanations } = resolveAccessLevel(canonical);
    expect(plan.languageComplexity).toBe("2");
    expect(plan.readingDemand).toBe("2");
    expect(plan.audioSupport).toBe(true);
    expect(plan.visualSupport).toBe("moderate");
    expect(plan.stepSize).toBe("small");
    expect(plan.breakPolicy).toBe("frequent");
    expect(plan.scaffoldLevel).toBe("moderate");
    expect(plan.hintPolicy).toBe("after_first_error");
    // Every non-default decision is explainable to a parent.
    const decisions = explanations.map((e) => e.decision);
    expect(decisions.some((d) => d.includes("reading demand"))).toBe(true);
    expect(decisions.some((d) => d.includes("read-aloud"))).toBe(true);
    for (const e of explanations) {
      expect(e.parentFacingSummary.length).toBeGreaterThan(0);
      expect(e.evidenceSources.length).toBeGreaterThan(0);
    }
  });

  it("the plan never carries the target grade down — it has no target field to lower", () => {
    const { plan } = resolveAccessLevel(canonical);
    // AccessPlan intentionally has no targetGrade. The explanation records
    // that the grade-4 objective is unchanged.
    expect((plan as unknown as Record<string, unknown>).targetGrade).toBeUndefined();
  });

  it("NEGATIVE: AAC response mode never reduces language complexity or choice richness by itself", () => {
    const { plan, explanations } = resolveAccessLevel({
      subjectKey: "reading",
      targetGrade: "4",
      deliveryLevel: "4",
      functioningLevel: "STANDARD",
      accessProfile: { responseMode: "aac", requiresAAC: true },
    });
    expect(plan.responseMode).toBe("aac");
    expect(plan.languageComplexity).toBe("4"); // comprehension untouched
    const aacExplanation = explanations.find((e) => e.decision.includes("AAC"));
    expect(aacExplanation?.teacherFacingSummary).toContain("Do not interpret mode as comprehension");
  });

  it("NEGATIVE: functioning level shapes choices/visuals, not language band", () => {
    const { plan } = resolveAccessLevel({
      subjectKey: "math",
      targetGrade: "4",
      deliveryLevel: "4",
      functioningLevel: "LOW_VERBAL",
    });
    expect(plan.choiceCount).toBe(2);
    expect(plan.visualSupport).toBe("high");
    expect(plan.languageComplexity).toBe("4"); // support tier ≠ ability band
  });

  it("subject-specific reading demand: math at band 3 with reading access at band 2", () => {
    const { plan } = resolveAccessLevel({
      subjectKey: "math",
      targetGrade: "4",
      deliveryLevel: "3",
      accessProfile: { readingAccessLevel: "2" },
    });
    expect(plan.languageComplexity).toBe("3"); // math instruction band
    expect(plan.readingDemand).toBe("2"); // word-problem reading load
  });

  it("faded scaffold (rung 0) resolves to independent with on-request hints", () => {
    const { plan } = resolveAccessLevel({ ...canonical, scaffoldRung: 0, baseline: { frustrationTolerance: "high" } });
    expect(plan.scaffoldLevel).toBe("independent");
    expect(plan.hintPolicy).toBe("on_request");
    expect(plan.examplesRequired).toBe(1);
  });

  it("NEGATIVE: motor-access response modes (switch, eye_gaze) never lower the language band", () => {
    for (const responseMode of ["switch", "eye_gaze", "partner_assisted"] as const) {
      const { plan } = resolveAccessLevel({
        subjectKey: "math",
        targetGrade: "4",
        deliveryLevel: "4",
        accessProfile: { responseMode },
      });
      expect(plan.responseMode).toBe(responseMode);
      expect(plan.languageComplexity).toBe("4"); // motor access ≠ cognitive estimate
      expect(plan.readingDemand).toBe("4");
    }
  });

  it("NEGATIVE: a diagnosis label is not an input — only evidence moves the plan", () => {
    // Neither resolver accepts a diagnosis/disability field; passing one as
    // an extra property changes nothing (evidence-based by construction).
    const withLabel = resolveAccessLevel({
      subjectKey: "math",
      targetGrade: "4",
      deliveryLevel: "4",
      ...( { diagnosis: "autism" } as object),
    });
    const without = resolveAccessLevel({ subjectKey: "math", targetGrade: "4", deliveryLevel: "4" });
    expect(withLabel.plan).toEqual(without.plan);
  });
});

/**
 * D-G: every baseline profile revision carries `accessProfile.responseMode`
 * (the assessment writer's neutral default is "touch"), so a profile-supplied
 * mode can never be read as an adult decision that beats an AAC
 * accommodation. Precedence (documented in access-plan.ts):
 *   1. an AAC need (requiresAAC, or an `aac` accommodation — required or
 *      active) → "aac", unless the profile names an AAC-compatible access
 *      route (switch, eye_gaze, partner_assisted), which is HOW the learner
 *      reaches their AAC and is kept;
 *   2. otherwise the profile's mode;
 *   3. otherwise "touch".
 * An AAC response mode never lowers the language band.
 */
describe("resolveAccessLevel — free-text read-aloud labels (D-H)", () => {
  const base = { subjectKey: "math", targetGrade: "4", deliveryLevel: "4", functioningLevel: "STANDARD" };

  it("'Read aloud', 'Text-to-speech', 'read-aloud' all turn audio support on", () => {
    for (const label of ["Read aloud", "Text-to-speech", "read-aloud", "TTS"]) {
      const { plan, explanations } = resolveAccessLevel({ ...base, activeAccommodations: [label] });
      expect(plan.audioSupport).toBe(true);
      const ra = explanations.find((e) => e.decision === "read-aloud enabled");
      expect(ra?.evidenceSources[0]?.source).toBe("iep");
    }
  });

  it("an unrecognised label moves nothing (it is reported by the support plan, not guessed here)", () => {
    const withUnknown = resolveAccessLevel({ ...base, activeAccommodations: ["Seat near the window"] });
    const without = resolveAccessLevel({ ...base, activeAccommodations: [] });
    expect(withUnknown.plan).toEqual(without.plan);
  });
});

describe("resolveAccessLevel — AAC accommodation vs a defaulted response mode (D-G)", () => {
  const base = { subjectKey: "reading", targetGrade: "4", deliveryLevel: "4", functioningLevel: "STANDARD" };

  it("an active AAC accommodation wins over the writer's default 'touch' and never lowers the language band", () => {
    const { plan, explanations } = resolveAccessLevel({
      ...base,
      accessProfile: { responseMode: "touch", languageComplexityLevel: "4", readingAccessLevel: "4" },
      activeAccommodations: ["aac"],
    });
    expect(plan.responseMode).toBe("aac");
    expect(plan.languageComplexity).toBe("4");
    expect(plan.readingDemand).toBe("4");
    const aac = explanations.find((e) => e.decision.includes("AAC"));
    expect(aac?.teacherFacingSummary).toContain("Do not interpret mode as comprehension");
  });

  it("a required AAC accommodation (merged into the governed accommodation list) wins over a defaulted 'touch'", () => {
    const { plan } = resolveAccessLevel({
      ...base,
      accessProfile: { responseMode: "touch" },
      // The planner passes brain tokens ∪ required profile entries.
      activeAccommodations: ["extended_time", "aac"],
    });
    expect(plan.responseMode).toBe("aac");
  });

  it("requiresAAC on the profile wins over a defaulted 'touch'", () => {
    const { plan } = resolveAccessLevel({ ...base, accessProfile: { responseMode: "touch", requiresAAC: true } });
    expect(plan.responseMode).toBe("aac");
    expect(plan.languageComplexity).toBe("4");
  });

  it("an explicit AAC-compatible access route (switch, eye_gaze, partner_assisted) is honoured alongside an AAC need", () => {
    for (const responseMode of ["switch", "eye_gaze", "partner_assisted"] as const) {
      const { plan, explanations } = resolveAccessLevel({
        ...base,
        accessProfile: { responseMode },
        activeAccommodations: ["aac"],
      });
      expect(plan.responseMode).toBe(responseMode);
      expect(plan.languageComplexity).toBe("4");
      // The AAC need is still declared — mode is never read as comprehension.
      expect(explanations.some((e) => e.decision.includes("AAC"))).toBe(true);
    }
  });

  it("a profile mode that conflicts with an AAC need (speech, typing) yields to AAC", () => {
    for (const responseMode of ["speech", "typing"] as const) {
      const { plan } = resolveAccessLevel({ ...base, accessProfile: { responseMode }, activeAccommodations: ["aac"] });
      expect(plan.responseMode).toBe("aac");
    }
  });

  it("D-H: free-text AAC labels from evidence are recognised (shared normalization)", () => {
    for (const label of ["AAC device", "Augmentative communication", "aac-device"]) {
      const { plan } = resolveAccessLevel({ ...base, accessProfile: { responseMode: "touch" }, activeAccommodations: [label] });
      expect(plan.responseMode).toBe("aac");
      expect(plan.languageComplexity).toBe("4");
    }
  });

  it("without an AAC need an explicit non-touch profile mode is honoured unchanged", () => {
    for (const responseMode of ["switch", "eye_gaze", "partner_assisted", "typing", "speech"] as const) {
      const { plan, explanations } = resolveAccessLevel({ ...base, accessProfile: { responseMode } });
      expect(plan.responseMode).toBe(responseMode);
      expect(explanations.some((e) => e.decision.includes("AAC"))).toBe(false);
    }
  });
});
