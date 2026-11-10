import { expect, it } from "vitest";
import { LINGUA_SPECS, LISTENING_MISCONCEPTIONS, generateLinguaTeachingSegment, linguaTeachingSegmentSchema, linguaEvidenceSupported, linguaChoiceSatisfies, linguaSelect } from "../../src/teaching/domains/lingua.js";

const listening = Object.entries(LINGUA_SPECS).filter(([, spec]) => spec.kind === "lingua_listening_timeline");
it.each(listening)("tags in-domain distractors and validates evidence for %s", (_id, spec) => {
  const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "evidence" })!;
  for (const task of [segment.model.guided, segment.model.misconception.fresh]) {
    expect(task.state.selected).toBeNull();
    for (const [index, choice] of task.choices.entries()) {
      if (index === task.correct) {
        expect(linguaEvidenceSupported(choice.state)).toBe(true);
        expect(choice.misconception).toBeUndefined();
      } else {
        expect(LISTENING_MISCONCEPTIONS).toContain(choice.misconception);
        expect(linguaChoiceSatisfies(choice.state)).toBe(false);
        if (choice.misconception === "guess_without_evidence") expect(linguaEvidenceSupported(choice.state)).toBe(false);
      }
    }
  }
});
it("rejects an unsupported guess even when its value is forged to match the goal", () => {
  const spec = LINGUA_SPECS["aivo.world-languages.12.infer-implied-meaning"]!;
  const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "guess" })!;
  const state = structuredClone(segment.model.guided.choices[0]!.state);
  state.options[0]!.value = state.goal.value;
  expect(linguaEvidenceSupported(state)).toBe(false);
  expect(linguaChoiceSatisfies(state)).toBe(false);
  expect(state.display.evidence).toContain("guess");
  expect(linguaEvidenceSupported(linguaSelect(state, null))).toBe(false);
  const forged = structuredClone(segment);
  forged.model.guided.choices[1]!.state.options[1]!.evidence = null;
  expect(linguaTeachingSegmentSchema.safeParse(forged).success).toBe(false);
});
it("uses every named listening misconception in authored content", () => {
  const tags = listening.flatMap(([, spec]) => [spec.demo, spec.guided, spec.fresh].flatMap(e => Object.values(e.misconceptions ?? { 0: "detail_from_wrong_line" })));
  for (const tag of LISTENING_MISCONCEPTIONS) expect(tags).toContain(tag);
});
