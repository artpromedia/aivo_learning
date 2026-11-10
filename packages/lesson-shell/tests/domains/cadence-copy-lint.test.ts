import { expect, it } from "vitest";
import { cadenceScriptEntries } from "../../src/teaching/domains/cadence-dump.js";
import { CADENCE_TOPIC_MAP } from "../../src/teaching/domains/cadence-topic-map.js";
import { generateCadenceSegment } from "../../src/teaching/domains/cadence.js";
import { generatePulseModel, PULSE_FOCUSES, PULSE_SCENARIOS } from "../../src/teaching/domains/cadence-pulse.js";
import { generateRhythmModel, RHYTHM_FOCUSES, RHYTHM_SCENARIOS } from "../../src/teaching/domains/cadence-rhythm.js";
import { generateStaffModel, STAFF_FOCUSES, STAFF_SCENARIOS } from "../../src/teaching/domains/cadence-staff.js";
import type { CadenceModel } from "../../src/teaching/domains/cadence-schema.js";

function lint(model: CadenceModel<unknown>) {
  for (const entry of cadenceScriptEntries(model)) {
    const { text } = entry;
    expect(text.length, entry.path).toBeGreaterThan(0); expect(text.length, entry.path).toBeLessThanOrEqual(entry.limit);
    expect(text, entry.path).not.toMatch(/_|aivo\.|u\.music\.|undefined|NaN|\[object|TODO|TBD|placeholder/);
    expect(text, entry.path).not.toMatch(/\b[a-z]+[A-Z][a-zA-Z]*\b|\b[a-z]+-[a-z]+\b|\s{2,}/);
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
it("lints every mapped script plus all implemented band, focus and scenario combinations", () => {
  for (const row of CADENCE_TOPIC_MAP) { const segment = generateCadenceSegment(row, { segmentId: "copy" }); if (segment) lint(segment.model as unknown as CadenceModel<unknown>); }
  for (const gradeBand of ["prek2", "35", "68", "912"] as const) {
    for (const focus of PULSE_FOCUSES) for (const scenario of PULSE_SCENARIOS) lint(generatePulseModel({ focus, scenario, gradeBand }, "copy"));
    for (const focus of RHYTHM_FOCUSES) for (const scenario of RHYTHM_SCENARIOS) lint(generateRhythmModel({ focus, scenario, gradeBand }, "copy"));
    for (const focus of STAFF_FOCUSES) for (const scenario of STAFF_SCENARIOS) lint(generateStaffModel({ focus, scenario, gradeBand }, "copy"));
  }
});

it("rejects feedback with no concrete reference to the example", () => {
  const model = generatePulseModel({ focus: "count_beats", scenario: PULSE_SCENARIOS[0], gradeBand: "35" }, "copy");
  model.guided.choices.find((_, i) => i !== model.guided.correct)!.feedback = "Try again and check your work.";
  expect(() => lint(model)).toThrow();
});
