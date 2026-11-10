import { expect, it } from "vitest";
import { LINGUA_SPECS, REGISTER_MISCONCEPTIONS, generateLinguaTeachingSegment, linguaTeachingSegmentSchema, linguaStateSchema, linguaDisplay, linguaSelect, linguaChoiceSatisfies, linguaMoveSatisfies } from "../../src/teaching/domains/lingua.js";
import type { LinguaState } from "../../src/teaching/domains/lingua.js";

const specs = Object.entries(LINGUA_SPECS).filter(([, s]) => s.kind === "lingua_register_roleplay");
const make = (id: string) => {
  const spec = LINGUA_SPECS[id]!;
  return generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "interaction" })!;
};
it.each(specs)("validates multiple replies but shows one satisfying choice for %s", (_id, spec) => {
  const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "all" })!;
  expect(segment).not.toBeNull();
  for (const state of [segment.model.beats[0]!.state, segment.model.guided.state, segment.model.misconception.fresh.state]) {
    expect(linguaChoiceSatisfies(state)).toBe(false);
    expect(linguaChoiceSatisfies(linguaSelect(state, 1))).toBe(true);
    expect(linguaChoiceSatisfies(linguaSelect(state, 0))).toBe(false);
    expect(linguaMoveSatisfies(state.interaction!, state.interaction!.alternative.move)).toBe(true);
    expect(state.display.message).toBe("No message selected yet.");
  }
});
it("requires a specific repair of the flagged misunderstanding", () => {
  const state = make("aivo.world-languages.3.snack-roleplay-order").model.guided.choices[1]!.state;
  expect(state.lines[state.interaction!.misunderstanding!.line]!.misunderstanding).toBe(true);
  const altered = structuredClone(state);
  altered.options[1]!.move!.repairOf = null;
  expect(linguaChoiceSatisfies(altered)).toBe(false);
  altered.options[1]!.move!.repairOf = 99;
  expect(linguaChoiceSatisfies(altered)).toBe(false);
});
it("accepts a second reply semantically but rejects showing two satisfying guided options", () => {
  const segment = make("aivo.world-languages.8.adjust-cultural-register");
  const task = segment.model.guided;
  const alt = task.state.interaction!.alternative;
  task.state.options[0] = { ...task.state.options[1]!, message: alt.message, move: alt.move };
  task.state.display = linguaDisplay(task.state);
  task.choices[0] = { label: alt.message, state: linguaSelect(task.state, 0) };
  task.choices[1]!.state = linguaSelect(task.state, 1);
  expect(linguaChoiceSatisfies(task.choices[0]!.state)).toBe(true);
  expect(linguaChoiceSatisfies(task.choices[1]!.state)).toBe(true);
  expect(linguaStateSchema.safeParse(task.state).success).toBe(true);
  expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(false);
});
it("requires asking the partner who has the missing information", () => {
  const state = make("aivo.world-languages.4.picture-talk-followups").model.guided.choices[1]!.state;
  expect(state.interaction!.gap.mode).toBe("ask");
  const altered = structuredClone(state);
  altered.interaction!.partnerKnowledge = [];
  expect(linguaChoiceSatisfies(altered)).toBe(false);
  expect(linguaStateSchema.safeParse(altered).success).toBe(false);
  altered.interaction!.partnerKnowledge = state.interaction!.partnerKnowledge;
  altered.interaction!.selfKnowledge.push({ key: altered.interaction!.gap.key, value: "already known" });
  expect(linguaChoiceSatisfies(altered)).toBe(false);
});
it("rejects copied information, mismatched address, universal claims and boundary invalidation", () => {
  for (const id of ["aivo.world-languages.1.ask-answer-names", "aivo.world-languages.8.adjust-cultural-register", "aivo.world-languages.5.present-tradition-reason", "aivo.world-languages.5.make-respond-invitations"]) {
    const state = make(id).model.beats[1]!.state;
    expect(linguaChoiceSatisfies(state)).toBe(true);
    expect(linguaChoiceSatisfies(linguaSelect(state, 0))).toBe(false);
    const altered = structuredClone(state);
    altered.options[1]!.move!.address = "vosotros";
    expect(linguaChoiceSatisfies(altered)).toBe(false);
    altered.options[1]!.move!.address = state.options[1]!.move!.address;
    altered.options[1]!.move!.scope = "universal";
    expect(linguaChoiceSatisfies(altered)).toBe(false);
  }
});
it("distinguishes sharing a missing fact from responding to a shared source", () => {
  const state = make("aivo.world-languages.5.present-tradition-reason").model.guided.choices[1]!.state;
  expect(state.interaction!.gap.mode).toBe("respond");
  expect(linguaChoiceSatisfies(state)).toBe(true);
  const altered = structuredClone(state);
  altered.interaction!.gap.mode = "supply";
  expect(linguaChoiceSatisfies(altered)).toBe(false);
});
it("requires simulation and rejects contact/payment details, real-send fields and forged display", () => {
  const state = make("aivo.world-languages.6.shopping-roleplay").model.guided.state;
  for (const change of [
    (s: LinguaState) => { delete s.interaction; },
    (s: LinguaState) => { Object.assign(s.interaction!, { simulation: false }); },
    (s: LinguaState) => { Object.assign(s.interaction!, { send: true }); },
    (s: LinguaState) => { s.interaction!.context = "Write to learner@example.com"; },
    (s: LinguaState) => { s.options[0]!.message = "Call +34 612 345 678"; },
    (s: LinguaState) => { s.interaction!.alternative.message = "Pay with 4111 1111 1111 1111"; },
    (s: LinguaState) => { s.display.interaction!.knowledge = ["forged facts"]; },
  ]) {
    const segment = make("aivo.world-languages.6.shopping-roleplay");
    const altered = structuredClone(state);
    change(altered);
    segment.model.guided.state = altered;
    expect(linguaTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  }
  const altered = structuredClone(state);
  altered.interaction!.selfKnowledge = [];
  altered.display = linguaDisplay(altered);
  expect(linguaStateSchema.safeParse(altered).success).toBe(false);
});
it("uses each interaction misconception in authored content", () => {
  const tags = specs.flatMap(([, spec]) => [spec.demo, spec.guided, spec.fresh].flatMap(p => Object.values(p.misconceptions ?? {})));
  for (const tag of REGISTER_MISCONCEPTIONS) expect(tags).toContain(tag);
});
