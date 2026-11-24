/**
 * C24: the Grade 12 two-sample inference definitions on
 * constructed-response/v1, the version 2 scored lesson that serves them, its
 * entry in the definitions-by-objective map, and its serving gate (the
 * enrolled statistics course and evidence-form rendering).
 *
 * Scorer cases the order names, by test: a valid interval interpretation; a
 * reversed group order with the sign that goes with it; an unjustified
 * causal claim; correct arithmetic with a claim the sampling design does not
 * support; wrong but plausible with its field cue; alternatives; outside the
 * rubric; the transfer item's experiment scope. The route behaviour is proved
 * over Postgres in learning-svc `tests/c24-two-sample-forms.integration.test.ts`.
 */
import { describe, expect, it } from "vitest";
import {
  CONSTRUCTED_RESPONSE_DEFINITIONS,
  constructedResponseDefinitionsForObjective,
  constructedResponseProblems,
  constructedResponseRegistry,
  projectEvidenceForm,
  scoreConstructedResponse,
  type ConstructedResponseDefinition,
} from "../src/constructed-response-scoring.js";
import { evidenceFormTag, type EvidenceFormValue } from "../src/constructed-response.js";
import {
  NOVA_TWO_SAMPLE_CHECK_FORM,
  NOVA_TWO_SAMPLE_DELAYED_FORM,
  NOVA_TWO_SAMPLE_RECHECK_FORM,
  NOVA_TWO_SAMPLE_TRANSFER_FORM,
} from "../src/scored-lessons/nova-two-sample-inference-forms.js";
import {
  getScoredLessonByKey,
  getTemplateById,
  projectLessonForClient,
  scoredLessonReviewCopy,
  scoredLessonServingGate,
  selectLesson,
  servableScoredLessonTemplates,
  validateScoredLesson,
  type SelectInput,
  type Step,
} from "../src/index.js";

type Values = Record<string, EvidenceFormValue>;
const num = (value: string): EvidenceFormValue => ({ kind: "number", value });
const text = (value: string): EvidenceFormValue => ({ kind: "text", value });
const interval = (lower: string, upper: string): EvidenceFormValue => ({ kind: "interval", lower, upper });
const score = (definition: ConstructedResponseDefinition, values: Values) => scoreConstructedResponse(definition, { values });
const outcomes = (result: ReturnType<typeof score>) => Object.fromEntries(result.criteria.map((c) => [c.id, c.detail ? `${c.outcome}:${c.detail}` : c.outcome]));

const STAT = "nova.two-sample-inference";
const ALL = [NOVA_TWO_SAMPLE_CHECK_FORM, NOVA_TWO_SAMPLE_TRANSFER_FORM, NOVA_TWO_SAMPLE_RECHECK_FORM, NOVA_TWO_SAMPLE_DELAYED_FORM];

const STAT_MET: Values = {
  difference: text("Riverside minus Hillcrest"),
  method: text("A two-proportion z interval, because the two towns were sampled separately and at random and each answer is yes or no."),
  conditions: text("Both samples are random and independent of each other, and each town has at least 10 yes and 10 no answers."),
  estimate: num("0.14"),
  interval: interval("0.04", "0.24"),
  conclusion: text(
    "We are 95% confident that the proportion of all Riverside residents who support the bike lane is between 4 and 24 percentage points higher than the proportion of Hillcrest residents.",
  ),
};

describe("C24 definitions: registered, valid, and findable by objective", () => {
  it("every definition has no problems and is registered at version 1", () => {
    for (const definition of ALL) {
      expect(constructedResponseProblems(definition), definition.formId).toEqual([]);
      expect(constructedResponseRegistry().get(definition.formId, 1)).toBe(definition);
      expect(CONSTRUCTED_RESPONSE_DEFINITIONS).toContain(definition);
    }
  });

  it("the objective map names every definition the objective's lesson serves", () => {
    expect(constructedResponseDefinitionsForObjective("aivo.math.12.two-sample-inference")).toEqual(ALL.map(evidenceFormTag));
  });

  it("the client projection holds no accepted value, statement or cue", () => {
    for (const definition of ALL) {
      const wire = JSON.stringify(projectEvidenceForm(definition));
      for (const held of ["statement", "cue", "accept", "reviewerNote", ...definition.criteria.map((c) => c.statement.slice(0, 40))]) expect(wire, `${definition.formId}: ${held}`).not.toContain(held);
    }
    expect(JSON.stringify(projectEvidenceForm(NOVA_TWO_SAMPLE_CHECK_FORM))).not.toMatch(/0\.24|0\.14/);
  });
});

describe("C24: Grade 12 two-sample inference read from the learner's comparison and conclusion", () => {
  it("a valid interval interpretation meets every criterion", () => {
    const result = score(NOVA_TWO_SAMPLE_CHECK_FORM, STAT_MET);
    expect(outcomes(result)).toEqual({ "group-order": "met", method: "met", conditions: "met", estimate: "met", interval: "met", conclusion: "met" });
    expect(result.outcome).toBe("met");
  });

  it("a reversed group order with the sign that goes with it is met, and the same numbers under the other order are not", () => {
    const reversed: Values = {
      ...STAT_MET,
      difference: text("p_hillcrest - p_riverside"),
      estimate: num("-0.14"),
      interval: interval("-0.24", "-0.04"),
      conclusion: text("Hillcrest residents are less likely to support the lane than Riverside residents, by about 4 to 24 percentage points."),
    };
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, reversed).outcome).toBe("met");
    const mixed = score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...reversed, estimate: num("0.14"), interval: interval("0.04", "0.24") });
    expect(outcomes(mixed)).toMatchObject({ estimate: "not_met:sign_mismatch", interval: "not_met:sign_mismatch" });
    expect(mixed.feedback).toMatchObject({ criterionId: "estimate", fieldIds: ["difference", "estimate"] });
  });

  it("an unjustified causal claim from a survey is not met, even with every number right", () => {
    const causal = score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conclusion: text("Living in Riverside causes people to support the bike lane more than living in Hillcrest.") });
    expect(causal.outcome).toBe("not_yet");
    expect(causal.feedback).toMatchObject({ criterionId: "conclusion", fieldIds: ["conclusion"], detail: "causal_claim" });
    expect(causal.feedback?.cue).toMatch(/surveyed, not assigned/);
    // A caveat that names causation is not a causal claim.
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conclusion: text("Riverside support is higher than Hillcrest support, but this survey does not show that the town causes it.") }).outcome).toBe("met");
  });

  it("correct arithmetic with a claim the sampling design does not support is not met", () => {
    for (const [conclusion, detail] of [
      ["Every Riverside resident supports the lane more than every Hillcrest resident.", "individual_claim"],
      ["Across the country, people like Riverside's support the lane more than people like Hillcrest's.", "beyond_population"],
      ["There is no convincing evidence of a difference between the towns.", "no_difference"],
      ["Hillcrest has the higher proportion of support.", "direction_reversed"],
    ] as const) {
      const result = score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conclusion: text(conclusion) });
      expect(outcomes(result).interval, conclusion).toBe("met");
      expect(result.feedback, conclusion).toMatchObject({ criterionId: "conclusion", detail });
    }
  });

  it("wrong but plausible: a paired method, one condition, a 90% interval, bounds reversed, each with its field cue", () => {
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, method: text("A matched pairs t interval because each town is paired with the other.") }).feedback).toMatchObject({ criterionId: "method", detail: "paired" });
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, method: text("A two-sample t interval for the difference in means because the samples are random.") }).feedback).toMatchObject({ criterionId: "method", detail: "wrong_parameter" });
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, method: text("A two-proportion z interval.") }).feedback).toMatchObject({ criterionId: "method", detail: "reason_missing" });
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conditions: text("The samples are random.") }).feedback).toMatchObject({ criterionId: "conditions", detail: "one_condition" });
    const ninety = score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, interval: interval("0.056", "0.224") });
    expect(ninety.feedback).toMatchObject({ criterionId: "interval", fieldIds: ["difference", "interval"] });
    expect(ninety.feedback?.cue).not.toMatch(/0\.0|0\.2/);
    expect(outcomes(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, interval: interval("0.24", "0.04") })).interval).toBe("not_met:reversed_bounds");
  });

  it("alternatives are met: percentage points, rounding within tolerance, another wording of the conclusion", () => {
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, estimate: num("14%"), interval: interval("4.0", "24.0") }).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, estimate: num("14 percentage points"), interval: interval("4 %", "24 %") }).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, interval: interval("0.0404", "0.2396") }).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conclusion: text("The proportion who support the lane is higher in the Riverside population than in the Hillcrest population.") }).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, difference: text("Riverside - Hillcrest") }).outcome).toBe("met");
  });

  it("outside the rubric: a difference without both names, a conclusion with no direction, a claim that a condition fails go to review", () => {
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, difference: text("p1 - p2") }).outcome).toBe("outside_rubric");
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conclusion: text("The two towns are not the same on this question.") }).outcome).toBe("outside_rubric");
    expect(score(NOVA_TWO_SAMPLE_CHECK_FORM, { ...STAT_MET, conditions: text("The 10% condition is not met because Hillcrest is a small town.") }).outcome).toBe("outside_rubric");
  });

  it("the transfer item: a randomized experiment supports a causal claim for people like the volunteers, not for all students", () => {
    const work: Values = {
      difference: text("Flashcard app minus Quiz app"),
      method: text("A two-sample t interval for the difference in means, because the volunteers were randomly assigned to two separate groups and gains are measurements."),
      conditions: text("Random assignment makes the groups independent, and each group has 32 volunteers, more than 30, with no strong skew."),
      estimate: num("2.6"),
      interval: interval("0.97", "4.23"),
      conclusion: text("Using the Flashcard app causes a higher mean gain than the Quiz app for volunteers like these, by about 1 to 4.2 points."),
    };
    expect(outcomes(score(NOVA_TWO_SAMPLE_TRANSFER_FORM, work))).toEqual({ "group-order": "met", method: "met", conditions: "met", estimate: "met", interval: "met", conclusion: "met" });
    // z, and a conservative df, are within tolerance.
    expect(score(NOVA_TWO_SAMPLE_TRANSFER_FORM, { ...work, interval: interval("1.01", "4.19") }).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_TRANSFER_FORM, { ...work, interval: interval("0.94", "4.26") }).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_TRANSFER_FORM, { ...work, conclusion: text("All students would score higher with the Flashcard app.") }).feedback).toMatchObject({ criterionId: "conclusion", detail: "beyond_sample" });
    expect(score(NOVA_TWO_SAMPLE_TRANSFER_FORM, { ...work, method: text("A two-proportion z interval because the groups were random.") }).feedback).toMatchObject({ criterionId: "method", detail: "wrong_parameter" });
    // The check's data do not satisfy the transfer item.
    expect(score(NOVA_TWO_SAMPLE_TRANSFER_FORM, STAT_MET).outcome).toBe("not_yet");
  });

  it("the recheck reads a negative difference: the second group is higher", () => {
    const recheck: Values = {
      difference: text("Lakeview minus Pinecrest"),
      method: text("A two-proportion z interval because the samples are separate random samples."),
      conditions: text("Random independent samples; at least 10 successes and failures in each."),
      estimate: num("-0.14"),
      interval: interval("-0.25", "-0.03"),
      conclusion: text("Pinecrest households are more likely to recycle weekly than Lakeview households."),
    };
    expect(score(NOVA_TWO_SAMPLE_RECHECK_FORM, recheck).outcome).toBe("met");
    expect(score(NOVA_TWO_SAMPLE_RECHECK_FORM, { ...recheck, conclusion: text("Lakeview households recycle more.") }).feedback).toMatchObject({ detail: "direction_reversed" });
    expect(score(NOVA_TWO_SAMPLE_DELAYED_FORM, { ...STAT_MET, difference: text("Eastside minus Westside"), estimate: num("0.15"), interval: interval("0.04", "0.26"), conclusion: text("Eastside riders are more likely to say their bus is on time.") }).outcome).toBe("met");
  });
});

describe("C24: the version 2 scored lesson", () => {
  const v2 = () => getScoredLessonByKey(STAT, 2)!;

  it("passes the completeness gate; version 2 is what a form-capable client of an enrolled learner is offered, and version 1 still resolves by id for a stored session", () => {
    expect(validateScoredLesson(v2()).issues).toEqual([]);
    expect(getTemplateById(`${STAT}.v1`)?.version).toBe(1);
    expect(getTemplateById(`${STAT}.v2`)?.version).toBe(2);
    const offered = servableScoredLessonTemplates("nova", { evidenceForms: true, enrolledCourses: ["AP Statistics"] }).map((t) => t.id);
    expect(offered).toContain(`${STAT}.v2`);
    expect(offered).not.toContain(`${STAT}.v1`);
    // A client that does not render evidence forms is offered version 1.
    const older = servableScoredLessonTemplates("nova", { evidenceForms: false, enrolledCourses: ["AP Statistics"] }).map((t) => t.id);
    expect(older).toContain(`${STAT}.v1`);
    expect(older).not.toContain(`${STAT}.v2`);
    expect(getScoredLessonByKey(STAT, 1)!.template.lesson.steps.find((s) => s.id === "ts-check-recycling")?.choices?.some((c) => c.correct)).toBe(true);
  });

  it("the independent check, the transfer item and the reserve forms serve the projection of their definition, with no key, no hint and no worked alternative", () => {
    const expected: Record<string, ConstructedResponseDefinition> = {
      "ts-check-bike-lane-work": NOVA_TWO_SAMPLE_CHECK_FORM,
      "ts-transfer-study-apps-work": NOVA_TWO_SAMPLE_TRANSFER_FORM,
      "ts-recheck-recycling-work": NOVA_TWO_SAMPLE_RECHECK_FORM,
      "ts-delayed-riders-work": NOVA_TWO_SAMPLE_DELAYED_FORM,
    };
    const def = v2();
    const steps: Step[] = [...def.template.lesson.steps, ...def.reserve.recheck, ...def.reserve.delayed];
    for (const [id, definition] of Object.entries(expected)) {
      const step = steps.find((s) => s.id === id)!;
      expect(step.evidenceForm, id).toEqual(projectEvidenceForm(definition));
      expect(step.choices ?? [], id).toEqual([]);
      expect([step.hints, step.anotherWay], id).toEqual([[], undefined]);
    }
    expect(steps.filter((s) => s.evidenceForm).map((s) => s.id).sort()).toEqual(Object.keys(expected).sort());
    const wire = JSON.stringify(projectLessonForClient(def.template.lesson));
    for (const held of ["0.240", "reviewerNote", "causal_claim", "group-order"]) expect(wire, held).not.toContain(held);
  });

  it("the reviewer copy carries each served form's definition: statements, checks and cues", () => {
    const copy = scoredLessonReviewCopy(v2()) as { constructedResponses?: Array<{ tag: string; criteria: { id: string; statement: string }[] }> };
    expect(copy.constructedResponses?.map((c) => c.tag)).toEqual([
      "nova.two-sample.check@1",
      "nova.two-sample.transfer@1",
      "nova.two-sample.recheck@1",
      "nova.two-sample.delayed@1",
    ]);
    expect(copy.constructedResponses![0]!.criteria.map((c) => c.id)).toEqual(["group-order", "method", "conditions", "estimate", "interval", "conclusion"]);
    expect("constructedResponses" in scoredLessonReviewCopy(getScoredLessonByKey(STAT, 1)!)).toBe(false);
  });
});

describe("C24: the serving gate keeps the course assignment (enrolled statistics course)", () => {
  const stat = () => getScoredLessonByKey(STAT, 2)!;
  const input = (extra: Partial<SelectInput> = {}): SelectInput => ({
    tutorSlug: "nova",
    adaptation: { subject: "math", difficultyBand: "on_grade", masteryBySkill: {} } as SelectInput["adaptation"],
    mode: "lesson",
    objective: { targetSkill: { id: "aivo.math.12.two-sample-inference", standardCode: null } as never, bridgeSkills: [], targetStatus: "validated" },
    gradeContext: { targetGrade: "12", deliveryLevel: "12" },
    scoredLessons: true,
    studioPractice: true,
    ...extra,
  });

  it("offers the lesson only to a learner enrolled in AP Statistics or Statistics, on a client that renders evidence forms", () => {
    expect(scoredLessonServingGate(stat(), { enrolledCourses: ["AP Statistics"], evidenceForms: true })).toBeNull();
    expect(scoredLessonServingGate(stat(), { enrolledCourses: ["statistics"], evidenceForms: true })).toBeNull();
    expect(scoredLessonServingGate(stat(), { enrolledCourses: ["Calculus"], evidenceForms: true })).toBe("course_not_enrolled");
    expect(scoredLessonServingGate(stat(), { enrolledCourses: ["AP Statistics"], evidenceForms: false })).toBe("evidence_form_unsupported");
    expect(scoredLessonServingGate(getScoredLessonByKey(STAT, 1)!, { enrolledCourses: ["Calculus"], evidenceForms: false })).toBe("course_not_enrolled");
    expect(selectLesson(input({ enrolledCourses: ["Statistics"], evidenceForms: true }))?.template.id).toBe(`${STAT}.v2`);
    // An enrolled learner on a client without evidence forms is served version 1.
    expect(selectLesson(input({ enrolledCourses: ["Statistics"], evidenceForms: false }))?.template.id).toBe(`${STAT}.v1`);
    const peer = selectLesson(input({ enrolledCourses: ["Calculus"], evidenceForms: true }));
    expect(peer?.template.id).not.toBe(`${STAT}.v2`);
    expect(peer?.template.id).not.toBe(`${STAT}.v1`);
    expect(peer?.scoredLessonWithheld).toEqual([{ templateId: `${STAT}.v2`, skillId: "aivo.math.12.two-sample-inference", reason: "course_not_enrolled" }]);
  });
});
