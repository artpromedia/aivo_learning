import { expect, it } from "vitest";
import { cadenceScriptEntries } from "../../src/teaching/domains/cadence-dump.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateCadenceSegment } from "../../src/teaching/domains/cadence.js";
import { generatePulseModel, PULSE_FOCUSES, PULSE_SCENARIOS } from "../../src/teaching/domains/cadence-pulse.js";
import { generateRhythmModel, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "../../src/teaching/domains/cadence-rhythm.js";
import { generateStaffModel, STAFF_FOCUSES, STAFF_SCENARIOS } from "../../src/teaching/domains/cadence-staff.js";
import type { CadenceModel } from "../../src/teaching/domains/cadence-schema.js";

function lint(model: CadenceModel<unknown>, gradeBand?: string) {
  for (const entry of cadenceScriptEntries(model)) {
    const { text } = entry;
    expect(text.length, entry.path).toBeGreaterThan(0); expect(text.length, entry.path).toBeLessThanOrEqual(entry.limit);
    expect(text, entry.path).not.toMatch(/_|aivo\.|u\.music\.|undefined|NaN|\[object|TODO|TBD|placeholder/);
    expect(text, entry.path).not.toMatch(/\b[a-z]+[A-Z][a-zA-Z]*\b|\b[a-z]+-[a-z]+\b|\s{2,}/);
    if (gradeBand === "prek2") expect(text, entry.path).not.toMatch(/\b\d+\.\d+\s+(?:beat|second|pulse)/);
    expect(text, entry.path).not.toMatch(/0 pulse spaces after|\bboxs\b/);
    expect(text, entry.path).not.toMatch(/(?=.*\bbox(?:es)?\b)(?=.*\bunits?\b)/);
    if (entry.sentence) expect(text, entry.path).toMatch(/[.!?]$/);
  }
  const concrete: string[] = [];
  const collect = (value: unknown): void => {
    if (typeof value === "number") concrete.push(String(value));
    else if (typeof value === "string" && value.length > 0) concrete.push(value);
    else if (Array.isArray(value)) value.forEach(collect);
    else if (value && typeof value === "object") Object.entries(value).forEach(([key, v]) => { collect(v); });
  };
  for (const task of [model.guided, model.misconception.fresh]) {
    const answer = task.choices[task.correct]!.label.toLowerCase();
    const distractors = task.choices.filter((_, i) => i !== task.correct);
    const withoutLabels = (feedback: string) => task.choices.reduce((copy, choice) => copy.replaceAll(choice.label.toLowerCase(), ""), feedback.toLowerCase()).replace(/[^\p{L}\p{N}]/gu, "");
    expect(withoutLabels(distractors[0]!.feedback!)).not.toBe(withoutLabels(distractors[1]!.feedback!));
    for (const text of [task.prompt, ...task.hints]) expect(text.toLowerCase()).not.toContain(answer);
    concrete.length = 0; collect(task.state);
    for (const c of task.choices.filter((_, i) => i !== task.correct)) {
      const grounded = concrete.some(token => {
        if (token.length === 1 && /[a-z]/.test(token)) return false;
        const escaped = token.replace(/[.*+?^${}()|[\]\\]/g, "\\$&");
        return new RegExp(`(^|[^\\p{L}\\p{N}])${escaped}($|[^\\p{L}\\p{N}])`, /^[A-G]$/.test(token) ? "u" : "iu").test(c.feedback!);
      });
      expect(grounded, c.feedback).toBe(true);
    }
  }
  expect(model.misconception.prompt.toLowerCase()).not.toContain(model.guided.choices[model.guided.correct]!.label.toLowerCase());
  expect(model.misconception.reteach[0]!.caption).not.toBe(model.guided.choices.find((_, i) => i !== model.guided.correct)!.feedback);
}
for (const row of CADENCE_TOPIC_MAP) if (["pulse_grid", "rhythm_grid", "staff_reader", "pitch_contour", "chord_stack", "form_map", "expression_compare", "listening_map", "motif_workshop", "ensemble_parts", "context_listening", "track_mixer", "rehearsal_log", "practice_loop", "vocal_phrase"].includes(row.kind)) it(`lints mapped script ${row.skillId}`, () => {
  const segment = generateCadenceSegment(row, { segmentId: "copy" }); expect(segment).not.toBeNull();
  lint(segment!.model as unknown as CadenceModel<unknown>, row.spec.gradeBand);
});
for (const gradeBand of ["prek2", "35", "68", "912"] as const) {
  for (const focus of PULSE_FOCUSES) for (const scenario of PULSE_SCENARIOS) it(`pulse copy ${gradeBand} ${focus} ${scenario}`, () => lint(generatePulseModel({ focus, scenario, gradeBand }, "copy"), gradeBand));
  for (const focus of RHYTHM_FOCUSES) for (const scenario of RHYTHM_SCENARIOS) it(`rhythm copy ${gradeBand} ${focus} ${scenario}`, () => lint(generateRhythmModel({ focus, scenario, gradeBand }, "copy"), gradeBand));
  for (const focus of STAFF_FOCUSES) for (const scenario of STAFF_SCENARIOS) it(`staff copy ${gradeBand} ${focus} ${scenario}`, () => lint(generateStaffModel({ focus, scenario, gradeBand }, "copy"), gradeBand));
}
it("rejects feedback with no concrete reference to the example", () => {
  const model = generatePulseModel({ focus: "count_beats", scenario: PULSE_SCENARIOS[0], gradeBand: "35" }, "copy");
  model.guided.choices.find((_, i) => i !== model.guided.correct)!.feedback = "Try again and check your work.";
  expect(() => lint(model)).toThrow();
});
it("rejects the same misconception explanation with only labels swapped", () => {
  const model = generatePulseModel({ focus: "count_beats", scenario: PULSE_SCENARIOS[0], gradeBand: "35" }, "copy");
  for (const choice of model.guided.choices.filter((_, i) => i !== model.guided.correct)) choice.feedback = `${choice.label}. Count all 4 pulse spaces.`;
  expect(() => lint(model)).toThrow();
});
