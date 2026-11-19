/**
 * Planted-defect & live-serving verification for the automated 224-matrix
 * anti-duplication, stem-similarity, answer-leakage, and register validator.
 */
import { describe, it } from "node:test";
import assert from "node:assert/strict";
import { auditMatrixCells, auditServingTemplates, normalizeStem, trigramJaccard } from "../check-224-matrix-quality.mjs";

function makeCleanCell(overrides = {}) {
  return {
    cellKey: "math:3",
    subject: "math",
    grade: "3",
    objectiveId: "u.math.ccss.3.nf.a.3a",
    servingSkillId: "ccss.math.3.nf.a.3a",
    lessonTitle: "When two fractions are the same number",
    courseAndOffering: { offeringClass: "universal", courseName: null, courseAssignmentRequired: false, placementResolution: "exact_grade_anchor", placementNote: "Exact anchor" },
    entryElicitation: { observableOutcome: "Identify equivalent fractions", warmupPrompt: "If you cut a granola bar in half and eat one piece, how much did you eat?" },
    workedExample: {
      formId: "math-3-model-1",
      context: "ribbon strip model",
      stimulus: "Two equal wooden strips show 1/2 and 2/4 lined up end-to-end on the workbench.",
      mediaRef: { kind: "diagram", altDescription: "Two aligned equal-length strips showing 1/2 and 2/4 covering the exact same span." },
      teacherThinkAloud: "Notice the total strip length stays unchanged while each half splits into two quarters.",
      disclosureTokens: ["wooden strips", "2/4 lined up"],
    },
    guidedPrompt: {
      formId: "math-3-guided-1",
      context: "garden bed partitions",
      stimulus: "A rectangular planter box is divided into thirds with one third planted in basil; split each third into two equal patches to name an equivalent sixth.",
      mediaRef: { kind: "diagram", altDescription: "Planter diagram showing one third subdivided into two equal sixths." },
      hints: ["Compare the shaded garden area before and after splitting."],
      expectedResponse: "2/6",
      successFeedback: "Two sixths covers the same basil area as one third.",
    },
    misconceptionAndRouting: {
      misconceptionId: "larger_denominator_larger_value",
      realisticLearnerResponse: "Claims 2/6 is bigger than 1/3 because 6 is larger than 3.",
      whyPlausible: "Applies whole-number magnitude intuition directly to denominators.",
      responseSpecificFeedback: "Splitting the planter into 6 equal parts makes each individual part smaller, so 2 of those smaller parts match 1 of the larger thirds.",
      alternativeRepresentationOrPrerequisite: { kind: "alternative_representation", prerequisiteSkillId: null, description: "Overlay transparent fraction strips." },
      accessBarrierRoute: "Offer tactile raised strips and read-aloud directions.",
      ambiguousResponseRoute: "Ask learner to point to the shaded length on both strips.",
    },
    independentOpportunity: {
      formId: "math-3-indep-1",
      evidenceMode: "scored_independent_check",
      context: "trail marker number line",
      stimulus: "On a bike trail marked from 0 to 1 kilometer, a rest bench sits at 3/4 km. Which fraction marked in eighths sits at the exact same bench?",
      mediaRef: { kind: "diagram", altDescription: "Number line from 0 to 1 marked in fourths above and eighths below with a bench at 3/4." },
      successCriterion: "Selects 6/8 and explains equal distance from 0.",
      answerKeyOrRubric: "6/8 because each fourth splits into two eighths at the same point on the trail.",
      plausibleDistractors: [
        { option: "3/8", misconceptionId: "kept_numerator_same", rationale: "Doubled denominator without scaling numerator." },
        { option: "5/8", misconceptionId: "additive_numerator_error", rationale: "Added 2 instead of multiplying by 2." },
      ],
      recordingRules: "Server-side keyed scoring.",
      scoringExclusions: ["Worked example exposure"],
    },
    transferOpportunity: {
      formId: "math-3-transfer-1",
      context: "measuring cup recipe",
      stimulus: "Maya needs 2/3 cup of oats for muffins, but only has a 1/6-cup scoop. How many 1/6-cup scoops fill the exact same amount?",
      mediaRef: { kind: "visual_scene", altDescription: "Measuring jug marked at 2/3 cup beside a 1/6-cup scoop." },
      expectedResponseOrRubric: "4 scoops (4/6 cup).",
      whatChanged: "Shifts from linear number line to liquid/dry volume scoops.",
    },
    delayedRetrieval: {
      applicable: true,
      formId: "math-3-delayed-1",
      context: "tile mosaic wall",
      stimulus: "An artist paints 2/5 of a narrow tile border blue. When the border is etched into tenths, how many tenths are painted blue?",
      mediaRef: { kind: "diagram", altDescription: "Rectangular tile border showing 2/5 blue alongside a 10-tile grid." },
      expectedResponseOrRubric: "4/10.",
      rationale: "7-day delayed retention check on fresh mosaic context.",
    },
    supportsAndAccommodations: { preserveConstruct: ["Read-aloud directions"], changeEvidence: ["Adult naming 6/8"], alternateMeasurementNeeded: ["Tactile tiles"] },
    authoringLineage: { reviewerState: "draft_pending_review", reviewedBy: null },
    teacherReviewPacket: { reviewerState: "draft_pending_review", reviewedBy: null },
    ...overrides,
  };
}

describe("224-matrix automated anti-duplication & leakage detector", () => {
  it("passes on a genuinely distinct clean cell", () => {
    const defects = auditMatrixCells([makeCleanCell()], { checkGlobalCount: false });
    assert.deepEqual(defects, []);
  });

  it("catches copied stems even after swapping names and numbers", () => {
    const cellA = makeCleanCell({ cellKey: "math:3" });
    const cellB = makeCleanCell({
      cellKey: "math:4",
      grade: "4",
      independentOpportunity: {
        ...makeCleanCell().independentOpportunity,
        stimulus: "On a bike trail marked from 0 to 1 kilometer, a rest bench sits at 5/6 km. Which fraction marked in twelfths sits at the exact same bench?",
      },
    });
    const defects = auditMatrixCells([cellA, cellB], { checkGlobalCount: false });
    assert.ok(defects.some((d) => d.code === "copied_normalized_stem" || d.code === "cross_cell_near_duplicate"));
  });

  it("catches worked-example disclosure leakage into independent checks", () => {
    const leaking = makeCleanCell();
    leaking.independentOpportunity.stimulus = "Use the wooden strips with 2/4 lined up to decide which fraction matches 1/2.";
    const defects = auditMatrixCells([leaking], { checkGlobalCount: false });
    assert.ok(defects.some((d) => d.code === "worked_example_answer_leak"));
  });

  it("catches non-neutral feedback, learner-surface labels, placeholders, indistinguishable distractors, and fabricated reviews", () => {
    const broken = makeCleanCell();
    broken.misconceptionAndRouting.responseSpecificFeedback = "That is wrong and a silly mistake for Grade 3.";
    broken.workedExample.stimulus += " TODO replace stem.";
    broken.independentOpportunity.plausibleDistractors = [
      { option: "3/8", misconceptionId: "m1", rationale: "Kept numerator unchanged." },
      { option: "3/8", misconceptionId: "", rationale: "" },
    ];
    broken.authoringLineage.reviewerState = "reviewed";
    broken.authoringLineage.reviewedBy = "synthetic-agent";
    const defects = auditMatrixCells([broken], { checkGlobalCount: false });
    const codes = new Set(defects.map((d) => d.code));
    assert.ok(codes.has("feedback_not_neutral"));
    assert.ok(codes.has("not_for_learner_surface"));
    assert.ok(codes.has("forbidden_placeholder"));
    assert.ok(codes.has("indistinguishable_distractor"));
    assert.ok(codes.has("unmapped_distractor"));
    assert.ok(codes.has("fabricated_human_review"));
  });

  it("verifies live @aivo/lesson-shell serving templates and 6 scored lessons have zero leakage defects", async () => {
    const defects = await auditServingTemplates();
    assert.deepEqual(defects, []);
  });

  it("normalizes names, numbers, and grade labels consistently", () => {
    assert.equal(normalizeStem("Maya solves 3/4 in Grade 3"), normalizeStem("Liam solves 5/8 in Grade 5"));
    assert.ok(trigramJaccard("compare two distinct trails today", "compare two distinct trails today") === 1);
  });
});
