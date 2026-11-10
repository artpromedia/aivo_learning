import { describe, expect, it } from "vitest";
import { generateEchoTeachingSegment, echoChoiceSatisfies, echoClaimHolds, echoMessage, echoTeachingSegmentSchema } from "../../src/teaching/domains/echo.js";
import { ECHO_LANGUAGE_SPECS } from "../../src/teaching/domains/echo-language-specs.js";
import { directionStateSchema, semanticStateSchema, sentenceStateSchema, listeningStateSchema } from "../../src/teaching/domains/echo-language-state.js";
import { directionOrder, directionResult, semanticMatches, sentenceExpected, sentenceFacts, listeningEvidence, type EchoLanguageKind, type DirectionState } from "../../src/teaching/domains/echo-language-engine.js";

const kinds: EchoLanguageKind[] = ["direction_scene", "semantic_map", "sentence_builder", "listening_timeline"];
describe.each(kinds)("%s language teaching", kind => {
  const specs = Object.values(ECHO_LANGUAGE_SPECS).filter(s => s.kind === kind);
  const spec = specs[0]!;
  const generate = () => generateEchoTeachingSegment(kind, spec, { segmentId: "language-test" })!;
  it("generates strict, deterministic, unscored segments for every default", () => {
    for (const current of specs) {
      const segment = generateEchoTeachingSegment(kind, current, { segmentId: "default" });
      expect(segment, current.construct).not.toBeNull();
      expect(echoTeachingSegmentSchema.safeParse(segment).success).toBe(true);
      expect(segment).toEqual(generateEchoTeachingSegment(kind, current, { segmentId: "default" }));
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|accuracy|recording)"/);
    }
  });
  it("derives choice messages, answer validity and claims from the engine", () => {
    for (const current of specs) {
      const m = generateEchoTeachingSegment(kind, current, { segmentId: "engine" })!.model;
      for (const task of [m.guided, m.misconception.fresh]) {
        expect(echoMessage(kind, task.state)).not.toBe(task.choices[task.correct]!.label);
        task.choices.forEach((choice, index) => {
          expect(choice.label).toBe(echoMessage(kind, choice.state));
          expect(echoChoiceSatisfies(kind, task.state, choice)).toBe(index === task.correct);
          expect(!!choice.misconception).toBe(index !== task.correct);
        });
      }
      expect(m.misconception.claimHolds).toBe(echoClaimHolds(kind, m.misconception.state));
      expect(m.misconception.claimHolds).toBe(false);
    }
  });
  it("keeps demonstration answers separate and fails closed for avoided content", () => {
    const m = generate().model;
    const answers = [m.guided.choices[m.guided.correct]!.label, m.misconception.fresh.choices[m.misconception.fresh.correct]!.label];
    expect(answers[0]).not.toBe(answers[1]);
    for (const beat of m.beats) expect(answers).not.toContain(echoMessage(kind, beat.state));
    expect(m.guided.prompt).not.toBe(m.misconception.fresh.prompt);
    expect(JSON.stringify(m.guided.choices)).not.toMatch(/✓|right answer|correct/i);
    expect(generateEchoTeachingSegment(kind, spec, { segmentId: "avoid", avoid: [echoMessage(kind, spec.demo.target).toUpperCase()] })).toBeNull();
    expect(generateEchoTeachingSegment(kind, spec, { segmentId: "empty", avoid: ["", " "] })).not.toBeNull();
    expect(generateEchoTeachingSegment("sound_contrast", spec, { segmentId: "mismatch" })).toBeNull();
  });
  it.each(["answer", "claim", "name", "label", "score", "speech", "fresh", "why", "context"])("rejects %s tampering", mutation => {
    const segment = structuredClone(generate());
    const m = segment.model;
    if (mutation === "answer") m.guided.correct = 0;
    if (mutation === "claim") m.misconception.claimHolds = !m.misconception.claimHolds;
    if (mutation === "name") delete m.guided.choices[0]!.misconception;
    if (mutation === "label") m.guided.choices[1]!.label += " ✓";
    if (mutation === "score") Object.assign(m.guided.state, { score: 1 });
    if (mutation === "speech") m.practice!.modes = ["spoken"];
    if (mutation === "fresh") m.misconception.fresh = m.guided;
    if (mutation === "why") m.beats.forEach(beat => delete beat.why);
    if (mutation === "context") m.guided.choices[1]!.state.situation = "A different scene";
    expect(echoTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
});

it("validates references and empty/error states without throwing", () => {
  for (const schema of [directionStateSchema, semanticStateSchema, sentenceStateSchema, listeningStateSchema]) {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse(null).success).toBe(false);
  }
  for (const kind of kinds) {
    const spec = Object.values(ECHO_LANGUAGE_SPECS).find(s => s.kind === kind)!;
    const segment = structuredClone(generateEchoTeachingSegment(kind, spec, { segmentId: "broken" })!);
    const state = segment.model.guided.choices[1]!.state;
    if ("instructions" in state) state.instructions[0]!.objectRef = "missing";
    if ("features" in state) state.selectedWord = "missing";
    if ("units" in state) state.order = ["missing"];
    if ("segments" in state) state.meanings[0]!.evidenceSegment = ["missing"];
    expect(() => echoTeachingSegmentSchema.safeParse(segment)).not.toThrow();
    expect(echoTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  }
});
it("derives direction order, condition and resulting object positions", () => {
  const state: DirectionState = { situation: "Follow the two actions.", objects: [{ id: "b", name: "block", color: "red", size: "large", position: "table" }], instructions: [{ verb: "move", objectRef: "b", relation: "box" }, { verb: "move", objectRef: "b", relation: "shelf" }], connector: "after", condition: true, goal: { mode: "follow", missing: null }, selectedOrder: [], question: null };
  expect(directionOrder(state)).toEqual([1, 0]);
  expect(directionResult({ ...state, selectedOrder: directionOrder(state) })[0]!.position).toBe("box");
  expect(directionOrder({ ...state, connector: "if", condition: false })).toEqual([]);
  expect(directionOrder({ ...state, connector: "before" })).toEqual([0, 1]);
});
it("uses semantic features and relation tables, not a stored answer index", () => {
  const s = ECHO_LANGUAGE_SPECS["asha.speech.k.vocabulary"]!.guided.state;
  if (!("features" in s)) throw new Error("Expected semantic state");
  expect(semanticMatches(s)).toEqual(["dog"]);
  expect(semanticMatches({ ...s, features: { ...s.features, category: "dish" } })).toEqual(["cup"]);
});
it("derives regular endings, verb agreement and clause meaning", () => {
  const s = ECHO_LANGUAGE_SPECS["asha.school.syn.complex"]!.demo.target;
  if (!("units" in s)) throw new Error("Expected sentence state");
  expect(sentenceExpected(s)).toBe("Mira carries a coat because it is cold");
  expect(sentenceFacts(s)).toEqual({ verbFits: true, relation: "cause" });
  expect(sentenceFacts({ ...s, time: "past" }).verbFits).toBe(false);
});
it("does not count irrelevant or unchecked sources as support", () => {
  const s = ECHO_LANGUAGE_SPECS["ccss.ela.sl.9-10.2"]!.demo.state;
  if (!("segments" in s)) throw new Error("Expected listening state");
  expect(listeningEvidence(s, "b")).toEqual(["part0", "part1"]);
  const unrelated = structuredClone(s); unrelated.segments[1]!.facts = [{ key: "other", value: "irrelevant" }];
  expect(echoClaimHolds("listening_timeline", { ...unrelated, selectedMeaning: "b" })).toBe(false);
  const unchecked = structuredClone(s); unchecked.segments[1]!.checked = false;
  expect(echoClaimHolds("listening_timeline", { ...unchecked, selectedMeaning: "b" })).toBe(false);
});
