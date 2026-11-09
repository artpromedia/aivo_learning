import { describe, expect, it } from "vitest";
import { ECHO_CONVERSATION_SPECS, ECHO_STORY_SPECS, generateEchoTeachingSegment, echoMessage, echoChoiceSatisfies, echoClaimHolds, echoTeachingSegmentSchema, conversationStateSchema, storyStateSchema, conversationFits, storyFits, conversationTurn, storyEvidence, type ConversationState } from "../../src/teaching/domains/echo.js";

describe.each(["conversation_map", "story_sequence"] as const)("%s", kind => {
  const specs = kind === "conversation_map" ? ECHO_CONVERSATION_SPECS : ECHO_STORY_SPECS;
  const first = Object.values(specs)[0]!;
  const generate = () => generateEchoTeachingSegment(kind, first, { segmentId: "discourse" })!;
  it("has a strict deterministic unscored example for every mapped row", () => {
    expect(Object.keys(specs)).toHaveLength(kind === "conversation_map" ? 65 : 37);
    for (const [id, spec] of Object.entries(specs)) {
      const result = generateEchoTeachingSegment(kind, spec, { segmentId: id });
      expect(result, id).not.toBeNull();
      expect(result).toEqual(generateEchoTeachingSegment(kind, spec, { segmentId: id }));
      expect(echoTeachingSegmentSchema.safeParse(result).success).toBe(true);
      expect(JSON.stringify(result)).not.toMatch(/"(?:score|mastery|accuracy|eyeContact|compliance)"/);
    }
  });
  it("derives messages, choices and misconceptions without answer markers", () => {
    for (const spec of Object.values(specs)) {
      const m = generateEchoTeachingSegment(kind, spec, { segmentId: "engines" })!.model;
      for (const task of [m.guided, m.misconception.fresh]) task.choices.forEach((choice, index) => {
        expect(choice.label).toBe(echoMessage(kind, choice.state));
        expect(echoChoiceSatisfies(kind, task.state, choice)).toBe(index === task.correct);
        expect(!!choice.misconception).toBe(index !== task.correct);
        expect(JSON.stringify(choice)).not.toMatch(/✓|right answer|correct/i);
      });
      expect(echoClaimHolds(kind, m.misconception.state)).toBe(m.misconception.claimHolds);
      expect(m.misconception.claimHolds).toBe(false);
      const answers = [m.guided.choices[m.guided.correct]!.label, m.misconception.fresh.choices[m.misconception.fresh.correct]!.label];
      expect(answers[0]).not.toBe(answers[1]);
      for (const beat of m.beats) expect(answers).not.toContain(echoMessage(kind, beat.state));
    }
  });
  it("fails closed for avoided demonstration content and mismatched kinds", () => {
    expect(generateEchoTeachingSegment(kind, first, { segmentId: "avoid", avoid: [echoMessage(kind, first.demo.target)] })).toBeNull();
    expect(generateEchoTeachingSegment(kind, first, { segmentId: "empty", avoid: ["", " "] })).not.toBeNull();
    expect(generateEchoTeachingSegment("sound_contrast", first, { segmentId: "mismatch" })).toBeNull();
  });
  it.each(["index", "claim", "name", "label", "context", "unknown", "speech", "fresh", "why", "reference"])("rejects %s tampering", mutation => {
    const seg = structuredClone(generate()); const m = seg.model;
    if (mutation === "index") m.guided.correct = 0;
    if (mutation === "claim") m.misconception.claimHolds = !m.misconception.claimHolds;
    if (mutation === "name") delete m.guided.choices[0]!.misconception;
    if (mutation === "label") m.guided.choices[1]!.label += " ✓";
    if (mutation === "context") m.guided.choices[1]!.state.situation = "Another scene";
    if (mutation === "unknown") Object.assign(m.guided.state, { compliance: true });
    if (mutation === "speech") m.practice!.modes = ["spoken"];
    if (mutation === "fresh") m.misconception.fresh = m.guided;
    if (mutation === "why") m.beats.forEach(b => delete b.why);
    if (mutation === "reference") {
      const state = m.guided.choices[1]!.state;
      if ("turns" in state) state.selectedTurn = "missing";
      if ("events" in state) state.plans[0]!.order = ["missing"];
    }
    expect(() => echoTeachingSegmentSchema.safeParse(seg)).not.toThrow();
    expect(echoTeachingSegmentSchema.safeParse(seg).success).toBe(false);
  });
});

it("accepts boundaries, repair and support as explicit goals, without disclosure or delivery judgments", () => {
  for (const id of ["aivo.speech.6.self-disclosure-line", "asha.school.prag.repair", "asha.school.advocacy"]) {
    const spec = ECHO_CONVERSATION_SPECS[id]!;
    const task = spec.guided.state as ConversationState;
    const target = spec.guided.target as ConversationState;
    expect(conversationFits(task, target)).toBe(true);
    expect(conversationTurn(target)?.function).toMatch(/boundary|repair|advocate/);
    const altered = structuredClone(target); altered.candidates[1]!.refersTo = null;
    expect(conversationFits(task, altered)).toBe(false);
  }
});
it("rejects empty states and normative delivery constraints", () => {
  for (const schema of [conversationStateSchema, storyStateSchema]) {
    expect(schema.safeParse({}).success).toBe(false);
    expect(schema.safeParse(null).success).toBe(false);
  }
  const example = ECHO_CONVERSATION_SPECS["asha.school.advocacy"]!.guided.state;
  for (const phrase of ["Make eye contact", "Use a normal voice", "Speak properly", "This is the wrong dialect"]) expect(conversationStateSchema.safeParse({ ...example, situation: phrase }).success).toBe(false);
});
it("derives evidence support and causal links rather than accepting a stored plan index", () => {
  const spec = ECHO_STORY_SPECS["asha.school.narr.expos"]!;
  const state = structuredClone(spec.guided.target);
  if (!("events" in state)) throw new Error("Expected story state");
  expect(storyFits(state, state)).toBe(true);
  state.plans[1]!.links[0]!.type = "then";
  expect(storyFits(state, state)).toBe(false);
  const evidence = structuredClone(ECHO_STORY_SPECS["ccss.ela.4.sl.4"]!.guided.target);
  if (!("events" in evidence)) throw new Error("Expected story state");
  expect(storyEvidence(evidence)).toEqual(["fact0", "fact1"]);
  evidence.plans[1]!.organizer.evidence = ["a", "c"];
  expect(storyFits(evidence, evidence)).toBe(false);
});
