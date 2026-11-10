import { expect, it } from "vitest";
import { cadenceWorkedModel } from "../../src/teaching/domains/cadence-model.js";

const example = (count: number) => ({ state: { count }, answer: `${count} beats`, prompt: "Count the grid.", hints: [], explanation: `${count} evenly spaced marks share this separate bar.`, distractors: [{ label: "5 beats", misconception: "extra_mark", feedback: "An extra mark is not printed." }, { label: "6 beats", misconception: "double_marks", feedback: "Do not count both edges as marks." }] });
const base = () => ({ kind: "pulse_grid" as const, family: "music_beat_pulse" as const, spec: { focus: "count_beats", scenario: "drum-circle", gradeBand: "35" as const }, segment: "demo", demo: { ...example(4), look: "Read this separate grid.", mark: "Point to each pulse mark." }, guided: example(2), fresh: example(3), opening: "Look.", why: "Spacing keeps time.", construct: "Pulse marks time.", claim: { type: "count_beats", params: { answer: "3 beats" } }, claimPrompt: "Does the claim fit?", claimHolds: false, reteach: "Trace each mark.", createPrompt: "Plan a pulse.", createLabels: ["First", "Second"] as [string, string], reflectionStems: ["I counted…"] });
it("walks through three demo beats", () => {
  expect(cadenceWorkedModel(base()).beats.map(b => b.id)).toEqual(["look", "mark", "conclude"]);
});
it.each(["guided", "fresh"] as const)("rejects a copied %s state", stage => {
  const config = base(); config.demo.state = config[stage].state;
  expect(() => cadenceWorkedModel(config)).toThrow(/distinct demo/);
});
it.each(["look", "mark", "explanation"] as const)("rejects a practice answer in the %s caption", caption => {
  const config = base(); config.demo[caption] = `The answer is ${config.guided.answer}.`;
  expect(() => cadenceWorkedModel(config)).toThrow(/practice answer/);
});
it("rejects an empty or guided demo answer", () => {
  for (const answer of ["", base().guided.answer]) expect(() => cadenceWorkedModel({ ...base(), demo: { ...base().demo, answer } })).toThrow();
});
it("requires an explicit binary opt-in before repeating the fresh answer", () => {
  const config = base(); config.demo.answer = config.fresh.answer;
  expect(() => cadenceWorkedModel(config)).toThrow();
  expect(() => cadenceWorkedModel({ ...config, demoMayRepeatFresh: true })).not.toThrow();
});
