/**
 * constructed-response/v1: the evidence form, its response, the shared
 * scorer and the registry, proved with the two fixtures.
 *
 * A subject definition (C8, C22, C23, C24) gets the same checks by calling
 * `constructedResponseProblems(definition)` and scoring its own cases with
 * `scoreConstructedResponse`; the last block shows the whole of it.
 */
import { describe, expect, it } from "vitest";
import {
  CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
  evidenceFormSchema,
  evidenceFormToLearnerWork,
  learnerWorkHasEvidenceFormParts,
  learnerWorkToEvidenceFormResponse,
  type EvidenceFormValue,
} from "../src/constructed-response.js";
import {
  CONSTRUCTED_RESPONSE_DEFINITIONS,
  CONSTRUCTED_RESPONSE_SCORER_VERSION,
  constructedResponseProblems,
  constructedResponseRegistry,
  createConstructedResponseRegistry,
  normalizeExpression,
  projectEvidenceForm,
  readNumberEntry,
  scoreConstructedResponse,
  type ConstructedResponseDefinition,
} from "../src/constructed-response-scoring.js";
import { CONSTRUCTED_RESPONSE_FIXTURES, FIXTURE_COOLING_MODEL_FORM, FIXTURE_EVIDENCE_EXPLAIN } from "../src/constructed-response-fixtures.js";
import { learnerWorkSchema } from "../src/learner-work.js";
import { stepSchema } from "../src/types.js";
import { projectStepForClient } from "../src/answer-key.js";

type Values = Record<string, EvidenceFormValue>;
const num = (value: string): EvidenceFormValue => ({ kind: "number", value });
const text = (value: string): EvidenceFormValue => ({ kind: "text", value });

const explain = (values: Values) => scoreConstructedResponse(FIXTURE_EVIDENCE_EXPLAIN, { values });
const cooling = (values: Values) => scoreConstructedResponse(FIXTURE_COOLING_MODEL_FORM, { values });
const outcomes = (score: ReturnType<typeof explain>) => Object.fromEntries(score.criteria.map((c) => [c.id, c.outcome]));

const COOLING_MET: Values = {
  readings: { kind: "table", cells: [["0", "20"], ["2", "16"], ["5", "10"]] },
  rate: num("2 °C/min"),
  range: { kind: "interval", lower: "10", upper: "20" },
  method: { kind: "ordering", order: ["set", "run", "record", "compare"] },
};

describe("constructed-response/v1: the evidence form (client projection)", () => {
  it("is the requested shape and holds nothing a criterion holds", () => {
    const form = projectEvidenceForm(FIXTURE_COOLING_MODEL_FORM);
    expect(evidenceFormSchema.safeParse(form).success).toBe(true);
    expect(Object.keys(form).sort()).toEqual(["assistanceAllowed", "fields", "formId", "version"]);
    expect(form.assistanceAllowed).toBe(false);
    expect(form.fields.map((f) => [f.id, f.kind])).toEqual([["readings", "table"], ["rate", "number"], ["range", "interval"], ["method", "ordering"]]);
    const wire = JSON.stringify(projectEvidenceForm(FIXTURE_EVIDENCE_EXPLAIN)) + JSON.stringify(form);
    for (const held of ["criteria", "accept", "reject", "statement", "cue", "review", "tolerance", "reviewerNote", "same_size", "measured drop"]) expect(wire, held).not.toContain(held);
    // The only thing `assistanceAllowed` may say.
    expect(evidenceFormSchema.safeParse({ ...form, assistanceAllowed: true }).success).toBe(false);
  });

  it("accepts the exact request shape and refuses a field that cannot be rendered", () => {
    const requested = { formId: "nova.derivative-limit", version: 2, fields: [{ id: "slope", kind: "number", label: "Limiting slope", unit: "m/s" }, { id: "steps", kind: "table", label: "Shrinking steps", rows: 3, cols: 2 }], assistanceAllowed: false };
    expect(evidenceFormSchema.safeParse(requested).success).toBe(true);
    const field = (over: Record<string, unknown>) => evidenceFormSchema.safeParse({ ...requested, fields: [{ id: "f", kind: "text", label: "x", ...over }] }).success;
    expect(field({ kind: "table" })).toBe(false); // a table needs columns
    expect(field({ kind: "table", cols: 2 })).toBe(true); // rows may be added during work
    expect(field({ kind: "ordering" })).toBe(false); // an ordering needs what is ordered
    expect(field({ kind: "text", rows: 2, cols: 2 })).toBe(false);
    expect(field({ kind: "text", unit: "cm" })).toBe(false);
    expect(field({ kind: "essay" })).toBe(false);
    expect(evidenceFormSchema.safeParse({ ...requested, fields: [requested.fields[0], requested.fields[0]] }).success).toBe(false);
  });

  it("rides on a step unchanged and reaches the client as it is", () => {
    const step = stepSchema.parse({ id: "t1", stage: "show", kind: "mcq", prompt: "Record the model.", hints: [], isCheck: true, evidenceForm: projectEvidenceForm(FIXTURE_COOLING_MODEL_FORM) });
    expect(projectStepForClient(step).evidenceForm).toEqual(projectEvidenceForm(FIXTURE_COOLING_MODEL_FORM));
  });
});

describe("constructed-response/v1: the response rides in learner-work/v1", () => {
  it("round-trips every field kind through the envelope", () => {
    const form = projectEvidenceForm(FIXTURE_COOLING_MODEL_FORM);
    const work = evidenceFormToLearnerWork(form, { values: COOLING_MET }, { stepId: "t1", responseMode: "type" });
    expect(learnerWorkSchema.safeParse(work).success).toBe(true);
    expect(work.parts.map((p) => `${p.kind}:${p.id}`)).toEqual([
      "typed_step:readings.r1", "typed_step:readings.r2", "typed_step:readings.r3", "typed_step:rate", "typed_step:range.lower", "typed_step:range.upper", "placement:method",
    ]);
    const back = learnerWorkToEvidenceFormResponse(form, JSON.parse(JSON.stringify(work)));
    expect(back).toEqual({ formId: form.formId, version: form.version, values: COOLING_MET });
    expect(cooling(back.values).outcome).toBe("met");
  });

  it("a field with no part reads as empty, and an envelope with no form part is not a form response", () => {
    const form = projectEvidenceForm(FIXTURE_EVIDENCE_EXPLAIN);
    const back = learnerWorkToEvidenceFormResponse(form, { parts: [] });
    expect(back.values).toEqual({ sentence: num(""), why: text(""), wonder: text("") });
    expect(learnerWorkHasEvidenceFormParts(form, { parts: [] })).toBe(false);
    expect(learnerWorkHasEvidenceFormParts(form, { parts: [{ kind: "selection", id: "pick", surfaceId: "t1:choices", ids: ["option:1"] }] })).toBe(false);
    expect(learnerWorkHasEvidenceFormParts(form, null)).toBe(false);
    expect(learnerWorkHasEvidenceFormParts(form, evidenceFormToLearnerWork(form, { values: { sentence: num("2") } }, { stepId: "t1" }))).toBe(true);
  });

  it("round-trips learner-added table rows when the form has no fixed row count", () => {
    const form = evidenceFormSchema.parse({
      formId: "open-table",
      version: 1,
      assistanceAllowed: false,
      fields: [{ id: "values", kind: "table", label: "Values", cols: 2, columns: ["x", "y"] }],
    });
    const values = { values: { kind: "table", cells: [["1", "2"], ["3", "4"]] } as EvidenceFormValue };
    const work = evidenceFormToLearnerWork(form, { values }, { stepId: "table-step" });
    expect(work.parts.map((part) => part.id)).toEqual(["values.r1", "values.r2"]);
    expect(learnerWorkToEvidenceFormResponse(form, work).values).toEqual(values);
    expect(learnerWorkHasEvidenceFormParts(form, work)).toBe(true);
  });
});

describe("constructed-response/v1: reading numbers and expressions", () => {
  it("reads integers, decimals, fractions, signs and a trailing unit", () => {
    const read = (entry: string) => {
      const r = readNumberEntry(entry);
      return r.status === "ok" ? [r.number.value, r.number.unit] : r.status;
    };
    expect(read("6")).toEqual([6, null]);
    expect(read(" -0.5 ")).toEqual([-0.5, null]);
    expect(read("−2")).toEqual([-2, null]);
    expect(read(".5")).toEqual([0.5, null]);
    expect(read("3/4")).toEqual([0.75, null]);
    expect(read("6 m/s")).toEqual([6, "m/s"]);
    expect(read("2 °C per minute")).toEqual([2, "°c/minute"]);
    expect(read("")).toBe("blank");
    // Not a number this reader parses: outside the rubric later, never wrong.
    for (const entry of ["about six", "1,000", "6+h", "6 7", "3/0"]) expect(read(entry), entry).toBe("unreadable");
  });

  it("compares expressions without caring about spaces or the spelling of minus and times", () => {
    expect(normalizeExpression(" 6 + h ")).toBe(normalizeExpression("6+H"));
    expect(normalizeExpression("2·x − 1")).toBe("2*x-1");
  });
});

describe("fixture 1: cite the sentence and explain it", () => {
  it("accepts equivalent explanations and either defensible sentence", () => {
    const explanations = [
      "The shade cup was cooler.",
      "It shows the cup in the shade stayed colder than the sun cup.",
      "the cup in the sun got hotter",
      "It's cooler in the shade!",
    ];
    for (const sentence of ["2", "4"]) {
      for (const why of explanations) {
        const score = explain({ sentence: num(sentence), why: text(why) });
        expect(score.outcome, `${sentence} / ${why}`).toBe("met");
        expect(score.feedback).toBeNull();
      }
    }
  });

  it("an irrelevant mark is not yet, with a cue tied to that field and no answer in it", () => {
    const score = explain({ sentence: num("3"), why: text("The shade cup was cooler.") });
    expect(score.outcome).toBe("not_yet");
    expect(outcomes(score)).toEqual({ evidence: "not_met", reasoning: "met" });
    expect(score.feedback).toEqual({ criterionId: "evidence", fieldIds: ["sentence"], cue: "Read the sentence you chose again. Does it report something that was measured?" });
    expect(score.feedback!.cue).not.toMatch(/\b[24]\b/);
  });

  it("a known misreading in the explanation is not yet, with the reasoning cue", () => {
    const score = explain({ sentence: num("2"), why: text("Because both cups are the same size.") });
    expect(score.outcome).toBe("not_yet");
    expect(score.feedback).toMatchObject({ criterionId: "reasoning", fieldIds: ["why"] });
  });

  it("an explanation the rubric did not anticipate is outside the rubric, never wrong", () => {
    const score = explain({ sentence: num("4"), why: text("Sunlight carries energy, so that water gained more of it over the hour.") });
    expect(score.outcome).toBe("outside_rubric");
    expect(outcomes(score)).toEqual({ evidence: "met", reasoning: "outside_rubric" });
    expect(score.feedback).toBeNull();
    // An unreadable number is outside the rubric too.
    expect(explain({ sentence: num("the second one"), why: text("The shade cup was cooler.") }).outcome).toBe("outside_rubric");
  });

  it("whitespace-only work is blank, and one accepted value alone is incomplete", () => {
    const blank = explain({ sentence: num("   "), why: text("\n\t ") });
    expect(blank.outcome).toBe("blank");
    expect(blank.criteria.every((c) => c.outcome === "blank")).toBe(true);
    const alone = explain({ sentence: num("2") });
    expect(alone.outcome).toBe("incomplete");
    expect(alone.feedback).toMatchObject({ criterionId: "reasoning", fieldIds: ["why"], cue: null });
  });

  it("the optional field is voluntary and ungraded: any text there changes nothing", () => {
    const base = { sentence: num("2"), why: text("The shade cup was cooler.") };
    const withWonder = explain({ ...base, wonder: text("I wonder if the cups are the same size and it is all wrong.") });
    expect(withWonder).toEqual(explain(base));
    expect(explain({ wonder: text("only this") }).outcome).toBe("blank");
  });
});

describe("fixture 2: record and read a cooling model", () => {
  const withValue = (id: string, value: EvidenceFormValue) => cooling({ ...COOLING_MET, [id]: value });

  it("accepts any table that fits the model (the learner chooses the times)", () => {
    expect(cooling(COOLING_MET).outcome).toBe("met");
    expect(withValue("readings", { kind: "table", cells: [["1", "18"], ["3", "14"], ["4", "12"]] }).outcome).toBe("met");
    expect(withValue("readings", { kind: "table", cells: [["0.5", "19"], ["5", "10.4"], ["2.5", "15"]] }).outcome).toBe("met");
  });

  it("points to the table when a row does not fit, is unfinished or repeats a time", () => {
    const wrong = withValue("readings", { kind: "table", cells: [["0", "20"], ["2", "18"], ["5", "10"]] });
    expect(wrong.outcome).toBe("not_yet");
    expect(wrong.feedback).toMatchObject({ criterionId: "readings-fit", fieldIds: ["readings"] });
    const unfinished = withValue("readings", { kind: "table", cells: [["0", "20"], ["2", ""], ["5", "10"]] });
    expect(unfinished.outcome).toBe("incomplete");
    expect(unfinished.feedback).toMatchObject({ criterionId: "readings-fit", cue: "One row of your table is not finished yet.", detail: "incomplete" });
    const repeated = withValue("readings", { kind: "table", cells: [["2", "16"], ["2", "16"], ["5", "10"]] });
    expect(repeated.feedback).toMatchObject({ detail: "repeated_time", cue: "Two rows use the same time. Choose a different time for one of them." });
    expect(withValue("readings", { kind: "table", cells: [["start", "20"], ["2", "16"], ["5", "10"]] }).outcome).toBe("outside_rubric");
  });

  it("accepts the rate in either unit and either sign, within tolerance", () => {
    for (const rate of ["2 °C/min", "-2 °C/min", "2.04 C/min", "2 degrees per minute", "120 °C/h", "-118 °C per hour"]) {
      expect(withValue("rate", num(rate)).outcome, rate).toBe("met");
    }
  });

  it("separates a wrong rate, a missing unit, the wrong unit and a unit it does not know", () => {
    const rate = (entry: string) => withValue("rate", num(entry));
    expect(rate("3 °C/min")).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "rate", cue: "Look at two rows of your table. How much does the temperature change, and over how much time?" } });
    expect(rate("2")).toMatchObject({ outcome: "not_yet", feedback: { detail: "unit_missing", cue: "Your rate needs a unit. What is changing, and over what time?" } });
    expect(rate("2 °C/h")).toMatchObject({ outcome: "not_yet", feedback: { detail: "unit_mismatch" } });
    // An equivalent unit the definition does not list is for a person to read, not a miss.
    expect(rate("2 K/min").outcome).toBe("outside_rubric");
    expect(rate("two a minute").outcome).toBe("outside_rubric");
  });

  it("reads the interval with its own cues", () => {
    expect(withValue("range", { kind: "interval", lower: "10.3", upper: "19.8" }).outcome).toBe("met");
    expect(withValue("range", { kind: "interval", lower: "20", upper: "10" }).feedback).toMatchObject({ criterionId: "range", detail: "reversed", cue: "Put the lower temperature first." });
    expect(withValue("range", { kind: "interval", lower: "10", upper: "" }).feedback).toMatchObject({ detail: "incomplete", cue: "Give both ends of the interval." });
    expect(withValue("range", { kind: "interval", lower: "0", upper: "20" }).outcome).toBe("not_yet");
  });

  it("accepts two orders, sends a defensible third to review, and never accepts the served order", () => {
    const order = (ids: string[]) => withValue("method", { kind: "ordering", order: ids });
    expect(order(["set", "run", "record", "compare"]).outcome).toBe("met");
    expect(order(["set", "record", "run", "compare"]).outcome).toBe("met");
    expect(order(["run", "set", "record", "compare"]).outcome).toBe("outside_rubric");
    expect(order(["compare", "record", "run", "set"]).outcome).toBe("not_yet");
    expect(order(["set", "run"]).outcome).toBe("incomplete");
    const served = projectEvidenceForm(FIXTURE_COOLING_MODEL_FORM).fields.find((f) => f.id === "method")!.options!.map((o) => o.id);
    expect(order(served).outcome).toBe("not_yet");
  });

  it("the first criterion not met is the one pointed to, and every reading is ids only", () => {
    const score = cooling({ ...COOLING_MET, rate: num("9 °C/min"), range: { kind: "interval", lower: "1", upper: "2" } });
    expect(score.feedback?.criterionId).toBe("rate");
    expect(score).toMatchObject({ contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION, scorerVersion: CONSTRUCTED_RESPONSE_SCORER_VERSION, rubricId: "fixture.cooling-model@1" });
    expect(Object.keys(score.criteria[0]!).sort()).toEqual(["fieldIds", "id", "outcome"]);
  });
});

describe("constructed-response/v1: definitions and the registry (the extension point)", () => {
  it("the fixtures are valid definitions, and none is registered for serving", () => {
    for (const fixture of CONSTRUCTED_RESPONSE_FIXTURES) expect(constructedResponseProblems(fixture), fixture.formId).toEqual([]);
    expect(CONSTRUCTED_RESPONSE_DEFINITIONS.filter((d) => d.formId.startsWith("fixture."))).toEqual([]);
    expect(constructedResponseRegistry().get("fixture.cooling-model", 1)).toBeNull();
    for (const registered of constructedResponseRegistry().list()) expect(constructedResponseProblems(registered), registered.formId).toEqual([]);
  });

  it("a registry answers by form id and version, and refuses a repeat", () => {
    const registry = createConstructedResponseRegistry(CONSTRUCTED_RESPONSE_FIXTURES);
    expect(registry.get("fixture.evidence-explain", 1)).toBe(FIXTURE_EVIDENCE_EXPLAIN);
    expect(registry.get("fixture.evidence-explain", 2)).toBeNull();
    expect(registry.get("unknown.form", 1)).toBeNull();
    expect(() => createConstructedResponseRegistry([FIXTURE_EVIDENCE_EXPLAIN, FIXTURE_EVIDENCE_EXPLAIN])).toThrow(/registered twice/);
  });

  const broken = (edit: (definition: any) => void): string[] => {
    const copy = { ...FIXTURE_COOLING_MODEL_FORM, fields: FIXTURE_COOLING_MODEL_FORM.fields.map((f) => ({ ...f })), criteria: FIXTURE_COOLING_MODEL_FORM.criteria.map((c) => ({ ...c, check: { ...c.check } })) };
    edit(copy);
    return constructedResponseProblems(copy as ConstructedResponseDefinition);
  };

  it("refuses a definition whose cue states an accepted value", () => {
    expect(broken((d) => (d.criteria[1].cue = "The rate is 2 °C each minute.")).join(" ")).toMatch(/cue states an accepted number/);
    expect(broken((d) => (d.criteria[2].cue = "It stays between 10 and 20.")).join(" ")).toMatch(/cue states an accepted interval/);
  });

  it("refuses a criterion that reads an optional field, a missing field or the wrong kind of field", () => {
    const optional = { ...FIXTURE_EVIDENCE_EXPLAIN, criteria: [...FIXTURE_EVIDENCE_EXPLAIN.criteria, { id: "wonder", statement: "s", check: { kind: "text" as const, fieldId: "wonder", accept: ["yes"] }, cue: "c" }] };
    expect(constructedResponseProblems(optional).join(" ")).toMatch(/optional expression is never graded/);
    expect(broken((d) => (d.criteria[1].check.fieldId = "speed")).join(" ")).toMatch(/does not exist/);
    expect(broken((d) => (d.criteria[1].check.fieldId = "method")).join(" ")).toMatch(/cannot read the ordering field/);
  });

  it("refuses an ordering served in an accepted order, an incomplete accepted order and a pattern that does not compile", () => {
    expect(broken((d) => (d.criteria[3].check.accept = [["record", "compare", "set", "run"]])).join(" ")).toMatch(/served in an accepted order/);
    expect(broken((d) => (d.criteria[3].check.accept = [["set", "run"]])).join(" ")).toMatch(/not a complete order/);
    const pattern = { ...FIXTURE_EVIDENCE_EXPLAIN, criteria: FIXTURE_EVIDENCE_EXPLAIN.criteria.map((c) => (c.id === "reasoning" ? { ...c, check: { kind: "text" as const, fieldId: "why", accept: ["(unclosed"] } } : c)) };
    expect(constructedResponseProblems(pattern).join(" ")).toMatch(/unclosed group/);
    expect(() => createConstructedResponseRegistry([pattern])).toThrow(/cannot be registered/);
  });

  it("a custom check that throws surfaces as a throw: the caller keeps the work and reports no miss", () => {
    const throwing: ConstructedResponseDefinition = {
      ...FIXTURE_EVIDENCE_EXPLAIN,
      formId: "fixture.throwing",
      criteria: [{ id: "boom", statement: "s", cue: "c", check: { kind: "custom", fieldIds: ["sentence"], evaluate: () => { throw new Error("scorer down"); } } }],
    };
    expect(constructedResponseProblems(throwing)).toEqual([]);
    expect(() => scoreConstructedResponse(throwing, { values: { sentence: num("2") } })).toThrow("scorer down");
  });

  it("what a subject order writes: a definition, its problems check, and its own cases", () => {
    // f(x) = x^2 at x = 3 in miniature: the quotient for a nonzero step, then the limiting slope.
    const derivative: ConstructedResponseDefinition = {
      contractVersion: CONSTRUCTED_RESPONSE_CONTRACT_VERSION,
      formId: "example.difference-quotient",
      version: 1,
      title: "Example: simplify the quotient, then give the limit",
      fields: [
        { id: "quotient", kind: "text", label: "Simplify the difference quotient for a nonzero step h." },
        { id: "slope", kind: "number", label: "What does the quotient approach as h shrinks?" },
      ],
      criteria: [
        { id: "quotient", statement: "Simplifies to 6 + h.", check: { kind: "expression", fieldId: "quotient", accept: ["6+h", "h+6"], reject: ["6", "2x+h"] }, cue: "Expand the top, then divide every term by the step." },
        { id: "slope", statement: "Gives the limiting slope.", check: { kind: "number", fieldId: "slope", accept: [{ value: 6 }] }, cue: "Look at what is left of your quotient when the step is very small." },
      ],
      review: { route: "adult_review", reviewerNote: "An unlisted but equivalent form of the quotient." },
    };
    expect(constructedResponseProblems(derivative)).toEqual([]);
    const score = (values: Values) => scoreConstructedResponse(derivative, { values });
    expect(score({ quotient: text("6 + h"), slope: num("6") }).outcome).toBe("met");
    expect(score({ quotient: text("h+6"), slope: num("6") }).outcome).toBe("met");
    // A selected 6 alone cannot satisfy the rubric.
    expect(score({ slope: num("6") }).outcome).toBe("incomplete");
    expect(score({ quotient: text("6"), slope: num("6") })).toMatchObject({ outcome: "not_yet", feedback: { criterionId: "quotient", fieldIds: ["quotient"] } });
    expect(score({ quotient: text("(36 + 12h + h^2 - 36)/h"), slope: num("6") }).outcome).toBe("outside_rubric");
  });
});
