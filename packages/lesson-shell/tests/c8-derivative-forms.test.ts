/**
 * C8: the Grade 11 derivative definitions on constructed-response/v1, the
 * version 2 scored lesson that serves them, the definitions-by-objective
 * map, and the serving gate (course enrollment and evidence-form rendering).
 *
 * Scorer cases the order names, by test: correct; 6 + h and h + 6; a bare 6;
 * 6 with work; wrong but plausible with its field cue; alternative
 * strategies; outside the rubric; the transfer item's unit. The route
 * behaviour (hinted revision, fresh transfer, replay of a version 1 session,
 * a client without the form, a learner not enrolled) is proved over Postgres
 * in learning-svc `tests/c8-derivative-forms.integration.test.ts`.
 */
import { describe, expect, it } from "vitest";
import {
  CONSTRUCTED_RESPONSE_DEFINITIONS,
  CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE,
  constructedResponseDefinitionsForObjective,
  constructedResponseProblems,
  constructedResponseRegistry,
  projectEvidenceForm,
  scoreConstructedResponse,
  type ConstructedResponseDefinition,
} from "../src/constructed-response-scoring.js";
import { evidenceFormTag, type EvidenceFormValue } from "../src/constructed-response.js";
import {
  NOVA_DERIVATIVE_CHECK_FORM,
  NOVA_DERIVATIVE_DELAYED_FORM,
  NOVA_DERIVATIVE_RECHECK_FORM,
  NOVA_DERIVATIVE_TRANSFER_FORM,
  normalizeQuotient,
} from "../src/scored-lessons/nova-derivative-limit-forms.js";
import {
  clientCapabilitiesSchema,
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
const table = (...rows: string[][]): EvidenceFormValue => ({ kind: "table", cells: rows });
const interval = (lower: string, upper: string): EvidenceFormValue => ({ kind: "interval", lower, upper });
const score = (definition: ConstructedResponseDefinition, values: Values) => scoreConstructedResponse(definition, { values });
const outcomes = (result: ReturnType<typeof score>) => Object.fromEntries(result.criteria.map((c) => [c.id, c.detail ? `${c.outcome}:${c.detail}` : c.outcome]));

const CALC = "nova.derivative-as-limit";
const ALL = [
  NOVA_DERIVATIVE_CHECK_FORM,
  NOVA_DERIVATIVE_TRANSFER_FORM,
  NOVA_DERIVATIVE_RECHECK_FORM,
  NOVA_DERIVATIVE_DELAYED_FORM,
];

/* ----------------------------- C8 responses ----------------------------- */

/** f(x) = x^2 at x = 3: slopes 6 + h. */
const CALC_MET: Values = {
  steps: table(["0.1", "6.1"], ["0.01", "6.01"], ["0.001", "6.001"]),
  quotient: text("6 + h"),
  limit: num("6"),
  meaning: text("The slope of the graph at x = 3 is 6, so that is how steep f is there."),
};

describe("C8 definitions: registered, valid, and findable by objective", () => {
  it("every definition has no problems and is registered at version 1", () => {
    for (const definition of ALL) {
      expect(constructedResponseProblems(definition), definition.formId).toEqual([]);
      expect(constructedResponseRegistry().get(definition.formId, 1)).toBe(definition);
      expect(CONSTRUCTED_RESPONSE_DEFINITIONS).toContain(definition);
    }
  });

  it("the objective map names every definition the objective's lesson serves, each registered, and nothing else is found", () => {
    expect(constructedResponseDefinitionsForObjective("aivo.math.11.derivative-as-limit")).toEqual(ALL.map(evidenceFormTag));
    expect(constructedResponseDefinitionsForObjective("ccss-math.3.NF.A.3a")).toEqual([]);
    expect(constructedResponseDefinitionsForObjective("toString")).toEqual([]);
    const registered = new Set(CONSTRUCTED_RESPONSE_DEFINITIONS.map(evidenceFormTag));
    for (const tags of Object.values(CONSTRUCTED_RESPONSE_DEFINITIONS_BY_OBJECTIVE)) for (const tag of tags) expect(registered.has(tag), tag).toBe(true);
  });

  it("the client projection holds no accepted value, statement or cue", () => {
    for (const definition of ALL) {
      const wire = JSON.stringify(projectEvidenceForm(definition));
      for (const held of ["statement", "cue", "accept", "reviewerNote", ...definition.criteria.map((c) => c.statement.slice(0, 40))]) expect(wire, `${definition.formId}: ${held}`).not.toContain(held);
    }
    // The answers themselves.
    expect(JSON.stringify(projectEvidenceForm(NOVA_DERIVATIVE_CHECK_FORM))).not.toMatch(/6 \+ h|h \+ 6/);
  });
});

describe("C8: Grade 11 derivative read from the learner's work", () => {
  it("correct work meets every criterion; 6 + h, h + 6 and spaced or bracketed forms are the same quotient", () => {
    expect(score(NOVA_DERIVATIVE_CHECK_FORM, CALC_MET).outcome).toBe("met");
    for (const quotient of ["h+6", "6+h", "(6 + h)", "6 + 1h", "h + 6 for h ≠ 0", "6 + h, h != 0"]) {
      expect(normalizeQuotient(quotient) === "6+h" || normalizeQuotient(quotient) === "h+6" || normalizeQuotient(quotient) === "6+1h", quotient).toBe(true);
      expect(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, quotient: text(quotient) }).outcome, quotient).toBe("met");
    }
  });

  it("a bare 6 cannot satisfy the rubric: it is an unfinished response pointing to the empty work, never credit", () => {
    const bare = score(NOVA_DERIVATIVE_CHECK_FORM, { limit: num("6") });
    expect(bare.outcome).toBe("incomplete");
    expect(outcomes(bare)).toEqual({ "secant-slopes": "blank", quotient: "blank", limit: "met", meaning: "blank" });
    expect(bare.feedback).toMatchObject({ criterionId: "secant-slopes", fieldIds: ["steps"] });
    // The limit with the quotient but no slope table is still not enough.
    expect(score(NOVA_DERIVATIVE_CHECK_FORM, { limit: num("6"), quotient: text("6 + h") }).outcome).toBe("incomplete");
    // 6 with the supporting work is.
    expect(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, limit: num("6") }).outcome).toBe("met");
  });

  it("wrong but plausible: the function's height in place of the slope is not met, with a cue tied to that field that states no value", () => {
    const height = score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, limit: num("9") });
    expect(height.outcome).toBe("not_yet");
    expect(height.feedback?.criterionId).toBe("limit");
    expect(height.feedback?.fieldIds).toEqual(["limit"]);
    expect(height.feedback?.cue).toMatch(/slope column/);
    expect(height.feedback?.cue).not.toMatch(/\b6\b/);
    // A slope column of heights, and an inverted ratio, are named.
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps: table(["0.1", "9.61"], ["0.01", "9.0601"]) }))["secant-slopes"]).toBe("not_met:height_not_slope");
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps: table(["0.1", "0.1639"], ["0.01", "0.1664"]) }))["secant-slopes"]).toBe("not_met:inverted");
    // h set to 0 before simplifying, and a quotient left as a fraction over h.
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, quotient: text("6") })).quotient).toBe("not_met:limit_not_quotient");
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, quotient: text("(6h + h^2)/h") })).quotient).toBe("not_met:not_simplified");
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, quotient: text("9 + h") })).quotient).toBe("not_met");
    // A step of 0, steps all the same size, steps never near 0.
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps: table(["0", "6"], ["0.1", "6.1"]) }))["secant-slopes"]).toBe("not_met:zero_step");
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps: table(["0.1", "6.1"], ["-0.1", "5.9"]) }))["secant-slopes"]).toBe("not_met:repeated_step");
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps: table(["2", "8"], ["1", "7"]) }))["secant-slopes"]).toBe("not_met:steps_not_small");
    // Saying it is the graph's height is not met.
    expect(outcomes(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, meaning: text("It is the height of the graph at x = 3.") })).meaning).toBe("not_met:value_not_rate");
  });

  it("alternative correct strategies are met: steps from the left, fractions, two rows, rounded slopes, a symmetric difference", () => {
    for (const steps of [
      table(["-0.1", "5.9"], ["-0.01", "5.99"], ["", ""]),
      table(["1/10", "61/10"], ["1/100", "6.01"], ["1/1000", "6.001"]),
      table(["0.5", "6.5"], ["0.05", "6.05"], ["0.005", "6.005"]),
      table(["0.3", "6.3"], ["0.03", "6.03"], ["0.003", "6.00"]),
      // (f(3 + h) - f(3 - h)) / (2h) = 6 for every h.
      table(["0.1", "6"], ["0.01", "6"], ["0.001", "6"]),
    ]) {
      expect(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps }).outcome, JSON.stringify(steps)).toBe("met");
    }
    for (const meaning of ["the instantaneous rate of change of f at x = 3", "The tangent line at x = 3 has gradient 6", "f is increasing at 6 units of y per unit of x right at x = 3"]) {
      expect(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, meaning: text(meaning) }).outcome, meaning).toBe("met");
    }
  });

  it("outside the rubric: work the readers cannot place is kept for review, never not met", () => {
    for (const [field, value] of [
      ["quotient", text("6 + Δx")],
      ["quotient", text("(h^2 + 6h)h^-1")],
      ["meaning", text("It tells you about the curve there.")],
      ["meaning", text("Not the height but the slope at that point.")],
    ] as const) {
      const result = score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, [field]: value });
      expect(result.outcome, `${field}: ${JSON.stringify(value)}`).toBe("outside_rubric");
      expect(result.feedback).toBeNull();
    }
    expect(score(NOVA_DERIVATIVE_CHECK_FORM, { ...CALC_MET, steps: table(["tiny", "6.1"], ["0.01", "6.01"]) }).outcome).toBe("outside_rubric");
  });

  it("the transfer item reads a rate with its unit: missing and distance units are not met with their own cue; a unit the rubric does not list is review", () => {
    const work: Values = {
      steps: table(["0.1", "7.1"], ["0.01", "7.01"], ["0.001", "7.001"]),
      quotient: text("h + 7"),
      limit: num("7 m/s"),
      meaning: text("The cart is moving at 7 meters per second at t = 1 second."),
    };
    expect(score(NOVA_DERIVATIVE_TRANSFER_FORM, work).outcome).toBe("met");
    expect(score(NOVA_DERIVATIVE_TRANSFER_FORM, { ...work, limit: num("7 meters per second") }).outcome).toBe("met");
    const missing = score(NOVA_DERIVATIVE_TRANSFER_FORM, { ...work, limit: num("7") });
    expect(missing.feedback).toMatchObject({ criterionId: "limit", detail: "unit_missing" });
    expect(missing.feedback?.cue).toMatch(/unit/);
    expect(score(NOVA_DERIVATIVE_TRANSFER_FORM, { ...work, limit: num("7 m") }).feedback).toMatchObject({ criterionId: "limit", detail: "unit_mismatch" });
    expect(score(NOVA_DERIVATIVE_TRANSFER_FORM, { ...work, limit: num("7 furlongs/s") }).outcome).toBe("outside_rubric");
    expect(outcomes(score(NOVA_DERIVATIVE_TRANSFER_FORM, { ...work, meaning: text("The cart's position is 7 meters at t = 1 second.") })).meaning).toBe("not_met:value_not_rate");
    // The check's own answers do not satisfy the transfer item.
    expect(score(NOVA_DERIVATIVE_TRANSFER_FORM, CALC_MET).outcome).toBe("not_yet");
  });

  it("the recheck and the delayed form read their own functions", () => {
    expect(score(NOVA_DERIVATIVE_RECHECK_FORM, { steps: table(["0.1", "4.2"], ["0.01", "4.02"]), quotient: text("2h + 4"), limit: num("4"), meaning: text("the slope of g at x = 1") }).outcome).toBe("met");
    expect(score(NOVA_DERIVATIVE_DELAYED_FORM, { steps: table(["0.1", "5.1"], ["0.01", "5.01"]), quotient: text("5 + h"), limit: num("5"), meaning: text("the slope of k at x = 2") }).outcome).toBe("met");
  });
});

describe("C8: the version 2 scored lesson", () => {
  const v2 = (key: string) => getScoredLessonByKey(key, 2)!;
  const allSteps = (key: string): Step[] => {
    const def = v2(key);
    return [...def.template.lesson.steps, ...def.reserve.recheck, ...def.reserve.delayed];
  };

  it("pass the completeness gate; version 2 is what a form-capable client of an enrolled learner is offered, and version 1 still resolves by id for a stored session", () => {
    for (const key of [CALC]) {
      expect(validateScoredLesson(v2(key)).issues).toEqual([]);
      expect(getTemplateById(`${key}.v1`)?.version).toBe(1);
      expect(getTemplateById(`${key}.v2`)?.version).toBe(2);
      const offered = servableScoredLessonTemplates("nova", { evidenceForms: true, enrolledCourses: ["Calculus"] }).map((t) => t.id);
      expect(offered).toContain(`${key}.v2`);
      expect(offered).not.toContain(`${key}.v1`);
      // A client that does not render evidence forms is offered version 1.
      const older = servableScoredLessonTemplates("nova", { evidenceForms: false, enrolledCourses: ["Calculus"] }).map((t) => t.id);
      expect(older).toContain(`${key}.v1`);
      expect(older).not.toContain(`${key}.v2`);
    }
    // Version 1 is exactly what it was: its check is still a keyed choice.
    expect(getScoredLessonByKey(CALC, 1)!.template.lesson.steps.find((s) => s.id === "dl-check-distance")?.choices?.some((c) => c.correct)).toBe(true);
  });

  it("the independent check, the transfer item and the reserve forms serve the projection of their definition, with no key, no hint and no worked alternative", () => {
    const expected: Record<string, ConstructedResponseDefinition> = {
      "dl-check-parabola-work": NOVA_DERIVATIVE_CHECK_FORM,
      "dl-transfer-cart-work": NOVA_DERIVATIVE_TRANSFER_FORM,
      "dl-recheck-double-parabola-work": NOVA_DERIVATIVE_RECHECK_FORM,
      "dl-delayed-shifted-parabola-work": NOVA_DERIVATIVE_DELAYED_FORM,
    };
    const steps = allSteps(CALC);
    for (const [id, definition] of Object.entries(expected)) {
      const step = steps.find((s) => s.id === id)!;
      expect(step.evidenceForm, id).toEqual(projectEvidenceForm(definition));
      expect(step.choices ?? [], id).toEqual([]);
      expect([step.hints, step.anotherWay], id).toEqual([[], undefined]);
    }
    // Only those steps serve a form.
    expect(steps.filter((s) => s.evidenceForm).map((s) => s.id).sort()).toEqual(Object.keys(expected).sort());
  });

  it("the model no longer works the check's own function and point", () => {
    const model = v2(CALC).template.lesson.steps.find((s) => s.kind === "teach" && s.purpose === "teaching")!;
    expect(JSON.stringify(model)).not.toMatch(/t = 3|x = 3|6\.01/);
  });

  it("the client projection carries the form and nothing the definition holds", () => {
    const client = projectLessonForClient(v2(CALC).template.lesson);
    const check = client.steps.find((s) => s.id === "dl-check-parabola-work")!;
    expect(check.evidenceForm).toEqual(projectEvidenceForm(NOVA_DERIVATIVE_CHECK_FORM));
    const wire = JSON.stringify(client);
    for (const held of ["6 + h", "h + 6", "statement", "reviewerNote"]) expect(wire, held).not.toContain(held);
  });

  it("the reviewer copy carries each served form's definition: statements, checks and cues", () => {
    const copy = scoredLessonReviewCopy(v2(CALC)) as { constructedResponses?: Array<{ tag: string; criteria: { id: string; statement: string }[] }> };
    expect(copy.constructedResponses?.map((c) => c.tag)).toEqual([
      "nova.derivative-limit.check@1",
      "nova.derivative-limit.transfer@1",
      "nova.derivative-limit.recheck@1",
      "nova.derivative-limit.delayed@1",
    ]);
    expect(copy.constructedResponses![0]!.criteria.map((c) => c.id)).toEqual(["secant-slopes", "quotient", "limit", "meaning"]);
    // Version 1's reviewer copy is unchanged in shape (its review digest stays valid).
    expect("constructedResponses" in scoredLessonReviewCopy(getScoredLessonByKey(CALC, 1)!)).toBe(false);
  });
});

describe("C8: the serving gate (course enrollment and evidence-form rendering)", () => {
  const calc = () => getScoredLessonByKey(CALC, 2)!;

  it("offers the lesson only to an enrolled learner on a client that renders evidence forms", () => {
    expect(scoredLessonServingGate(calc(), { enrolledCourses: ["Calculus"], evidenceForms: true })).toBeNull();
    expect(scoredLessonServingGate(calc(), { enrolledCourses: ["  ap calculus ab "], evidenceForms: true })).toBeNull();
    expect(scoredLessonServingGate(calc(), { enrolledCourses: ["Precalculus"], evidenceForms: true })).toBe("course_not_enrolled");
    expect(scoredLessonServingGate(calc(), { enrolledCourses: ["Calculus"], evidenceForms: false })).toBe("evidence_form_unsupported");
    expect(scoredLessonServingGate(calc(), null)).toBe("course_not_enrolled");
    // Version 1 carries the course condition and no renderer condition.
    expect(scoredLessonServingGate(getScoredLessonByKey(CALC, 1)!, { enrolledCourses: ["Calculus"], evidenceForms: false })).toBeNull();
    expect(scoredLessonServingGate(getScoredLessonByKey(CALC, 1)!, { enrolledCourses: [], evidenceForms: true })).toBe("course_not_enrolled");
    // A lesson with neither condition is unaffected.
    expect(scoredLessonServingGate(getScoredLessonByKey("nova.equivalent-fractions")!, null)).toBeNull();
  });

  it("the capability is declared with the client's other capabilities on prepare", () => {
    expect(clientCapabilitiesSchema.safeParse({ evidence_form: true, tts: true }).success).toBe(true);
    expect(clientCapabilitiesSchema.safeParse({ evidence_forms: true }).success).toBe(false);
  });

  const input = (skillId: string, grade: string, extra: Partial<SelectInput> = {}): SelectInput => ({
    tutorSlug: "nova",
    adaptation: { subject: "math", difficultyBand: "on_grade", masteryBySkill: {} } as SelectInput["adaptation"],
    mode: "lesson",
    objective: { targetSkill: { id: skillId, standardCode: null } as never, bridgeSkills: [], targetStatus: "validated" },
    gradeContext: { targetGrade: grade, deliveryLevel: grade },
    scoredLessons: true,
    studioPractice: true,
    ...extra,
  });

  it("selection serves version 2 when the gate allows it; version 1 to an enrolled learner on a client without evidence forms; no scored lesson to a learner not enrolled; and says why", () => {
    const skill = "aivo.math.11.derivative-as-limit";
    const enrolled = selectLesson(input(skill, "11", { enrolledCourses: ["Calculus"], evidenceForms: true }));
    expect(enrolled?.template.id).toBe(`${CALC}.v2`);
    expect(enrolled?.context.objectiveBinding).toBe("target");
    expect(enrolled?.scoredLessonWithheld).toBeUndefined();

    const older = selectLesson(input(skill, "11", { enrolledCourses: ["Calculus"], evidenceForms: false }));
    expect(older?.template.id).toBe(`${CALC}.v1`);
    expect(older?.scoredLessonWithheld).toEqual([{ templateId: `${CALC}.v2`, skillId: skill, reason: "evidence_form_unsupported" }]);

    for (const extra of [{ enrolledCourses: ["Algebra II"], evidenceForms: true }, { evidenceForms: true }, {}] as const) {
      const pick = selectLesson(input(skill, "11", extra));
      expect(pick?.template.id, JSON.stringify(extra)).not.toBe(`${CALC}.v2`);
      expect(pick?.template.id, JSON.stringify(extra)).not.toBe(`${CALC}.v1`);
      expect(pick?.scoredLessonWithheld).toEqual([{ templateId: `${CALC}.v2`, skillId: skill, reason: "course_not_enrolled" }]);
    }
  });
});
