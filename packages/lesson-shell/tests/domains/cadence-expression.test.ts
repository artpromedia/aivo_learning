import { describe, expect, it } from "vitest";
import { assertCadenceDemo } from "./cadence-test-helpers.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateExpressionModel, deriveExpression, expressionAnswer, expressionStateSchema, expressionModelSchema, expressionCreateValid } from "../../src/teaching/domains/cadence-expression.js";
const rows = CADENCE_TOPIC_MAP.filter(row => row.kind === "expression_compare");
describe("expression_compare", () => {
  for (const row of rows) for (const gradeBand of ["prek2", "35", "68", "912"] as const) it(row.skillId + " " + gradeBand, () => {
    const spec = { ...row.spec, gradeBand }, model = generateExpressionModel(spec, "test");
    const parsed = expressionModelSchema.safeParse(model);
    expect(parsed.success, JSON.stringify(parsed.success ? {} : parsed.error.issues)).toBe(true);
    expect(generateExpressionModel(spec, "test")).toEqual(model);
    assertCadenceDemo(model, expressionAnswer, 3);
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.state.derived).toEqual(deriveExpression(task.state));
      expect(task.choices[task.correct]!.label).toBe(expressionAnswer(task.state, task.ask));
      for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(task.choices[task.correct]!.label.toLowerCase());
    }
    expect(model.create.options.every(o => expressionCreateValid(o.state))).toBe(true);
    expect(JSON.stringify(model)).not.toMatch(/"(?:score|mastery|points|xp)"/);
    const bad = structuredClone(model); bad.guided.state.derived.events[0]!.atBeat += 1;
    expect(expressionModelSchema.safeParse(bad).success).toBe(false);
    const wrong = structuredClone(model); wrong.guided.correct = (wrong.guided.correct + 1) % 3;
    expect(expressionModelSchema.safeParse(wrong).success).toBe(false);
  });
  it("rejects empty, unknown and invalid states", () => {
    for (const input of [null, {}, { kind: "unknown" }]) expect(expressionStateSchema.safeParse(input).success).toBe(false);
    expect(() => generateExpressionModel({ ...rows[0]!.spec, scenario: "unknown" }, "test")).toThrow();
    expect(() => expressionAnswer(generateExpressionModel(rows[0]!.spec, "test").guided.state, "unknown")).toThrow();
  });
});


it("derives tempo timing, velocity, articulation and source identity separately", () => {
  const s = generateExpressionModel(rows[0]!.spec, "facts").guided.state;
  const versions = structuredClone(s.versions);
  versions[0] = { ...versions[0], tempoBpm: 60, dynamic: "p", articulation: "legato" };
  versions[1] = { ...versions[1], tempoBpm: 120, dynamic: "f", articulation: "staccato" };
  const d = deriveExpression({ ...s, versions, arc: ["f", "f", "f"] });
  expect(d.faster).toBe("B has the faster pulse");
  expect(d.louder).toBe("B asks for more sound");
  expect(d.events[0]!.beats).toBe(1);
  expect(d.events.find(e => e.label.startsWith("Version B"))!.beats).toBe(0.225);
  expect(d.events.find(e => e.label.startsWith("Version B"))!.velocity).toBeGreaterThan(d.events[0]!.velocity!);
});
it("binds changing levels, instrument groups and a long expressive arc to their actual skills", () => {
  const arc = rows.find(r => r.spec.scenario === "pace-long-climaxes")!;
  expect(arc.spec.focus).toBe("phrase_shape");
  const model = generateExpressionModel(arc.spec, "arc");
  expect(model.guided.state.notes.length).toBeGreaterThanOrEqual(32);
  expect(new Set(model.guided.state.arc).size).toBeGreaterThan(1);
  const instruments = rows.find(r => r.spec.focus === "ensemble_type")!;
  const group = generateExpressionModel(instruments.spec, "group").guided.state;
  expect(group.members).toEqual(["violin", "violin", "viola", "cello"]);
  expect(group.derived.ensemble).toBe("String quartet");
});

it("uses actual accents and four dynamic cards in the skills that require them", () => {
  const accent = rows.find(r => r.spec.scenario === "perform-accents")!;
  const m = generateExpressionModel(accent.spec, "accent");
  expect(m.guided.state.versions[1].articulation).toBe("accent");
  const levels = rows.find(r => r.spec.scenario === "four-dynamic-levels")!;
  const order = generateExpressionModel(levels.spec, "levels");
  expect(order.guided.state.arc).toHaveLength(4);
  expect(order.misconception.fresh.state.arc).toHaveLength(4);
  expect(order.guided.state.derived.orderedDynamics).toHaveLength(4);
});
