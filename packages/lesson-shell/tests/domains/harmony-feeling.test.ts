import { describe, expect, it } from "vitest";
import {
  HARMONY_FEELING_SPECS, HARMONY_INTERESTS, feelingStateSchema, harmonyTeachingSegmentSchema,
  feelingMessage, feelingSatisfies, plausibleFeelings, harmonyChoiceSatisfies, harmonyClaimHolds,
  generateHarmonyTeachingSegment, type HarmonyTeachingSegment,
} from "../../src/teaching/domains/harmony.js";

const spec = HARMONY_FEELING_SPECS["aivo.sel.3.two-feelings-at-once"]!;
const generate = () => generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "feeling-test" })!;

describe("feeling explorer", () => {
  it("uses example-specific teaching copy and varied misconception probes", () => {
    const scripts = Object.values(HARMONY_FEELING_SPECS).map(spec => generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "copy" })!);
    for (const getText of [
      (s: HarmonyTeachingSegment) => s.model.guided.prompt,
      (s: HarmonyTeachingSegment) => s.model.guided.hints.join(" "),
      (s: HarmonyTeachingSegment) => s.model.guided.right,
      (s: HarmonyTeachingSegment) => s.model.misconception.prompt,
      (s: HarmonyTeachingSegment) => s.model.misconception.feedbackYes,
      (s: HarmonyTeachingSegment) => s.model.misconception.feedbackNo,
      (s: HarmonyTeachingSegment) => s.model.misconception.reteach[0]!.caption,
    ]) expect(new Set(scripts.map(getText)).size).toBe(scripts.length);
    expect(new Set(scripts.map(s => s.model.misconception.id)).size).toBe(3);
    for (const spec of Object.values(HARMONY_FEELING_SPECS)) {
      for (const e of [spec.demo, spec.guided, spec.fresh]) {
        expect(e.clues.join(" ")).not.toMatch(/I am not|not (sad|mad|glad|afraid)|, not |; none/i);
        expect([...e.feelings, e.excluded]).not.toContain("dreadful");
      }
    }
  });
  it("is deterministic, with an independent plain route and actual profile interest bridges", () => {
    expect(generate()).toEqual(generate());
    const segment = generate();
    expect(segment.model.bridges?.map(b => b.interest)).toEqual([...HARMONY_INTERESTS]);
    delete segment.model.bridges;
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
  });
  it("keeps all supported feelings without diagnosing a person", () => {
    const { state, choices, correct } = generate().model.guided;
    expect(plausibleFeelings(state)).toHaveLength(2);
    expect(feelingSatisfies(state, choices[correct]!.state)).toBe(true);
    expect(feelingSatisfies(state, choices[0]!.state)).toBe(false);
    expect(feelingSatisfies(state, choices[2]!.state)).toBe(false);
    expect(feelingSatisfies(state, { ...choices[correct]!.state, scene: "A different scene" })).toBe(false);
  });
  it("allows clarifying questions instead of certainty", () => {
    const state = generate().model.beats[2]!.state;
    expect(state.goal).toBe("question");
    expect(feelingMessage(state)).toBe(state.clarifyingQuestion);
    expect(harmonyClaimHolds("feeling_explorer", state)).toBe(true);
    expect(feelingSatisfies(state, { ...state, selected: { type: "question", text: "Your face proves you are sad." } })).toBe(false);
  });
  it("contradiction removes a candidate even when another clue supports it", () => {
    const state = generate().model.guided.state;
    state.candidates[0]!.contradictedBy = ["clue-1"];
    expect(plausibleFeelings(state)).toEqual([state.candidates[1]!.word]);
  });
  it("has optional intensity, not a required report of private feelings", () => {
    const state = generate().model.guided.state;
    expect(feelingStateSchema.safeParse({ ...state, intensity: "skip" }).success).toBe(true);
    delete state.intensity;
    expect(feelingStateSchema.safeParse(state).success).toBe(true);
    expect(generate().model.practice).toMatchObject({ skippable: true, modes: ["choose", "typed", "symbols"] });
  });
  it.each(Object.keys(HARMONY_FEELING_SPECS))("keeps engine and schema consistent for %s", id => {
    const segment = generateHarmonyTeachingSegment("feeling_explorer", HARMONY_FEELING_SPECS[id]!, { segmentId: "all-feelings" })!;
    expect(segment).not.toBeNull();
    for (const task of [segment.model.guided, segment.model.misconception.fresh]) {
      expect(task.choices.map(c => harmonyChoiceSatisfies("feeling_explorer", task.state, c))).toEqual(task.choices.map((_, i) => i === task.correct));
      for (const choice of task.choices) expect(choice.label).toBe(feelingMessage(choice.state));
    }
    expect(segment.model.misconception.claimHolds).toBe(harmonyClaimHolds("feeling_explorer", segment.model.misconception.state));
  });
  it.each(["EXCITED", "nervous", "new club", "Jay", "what words fit", "cannot wait"])("fails closed rather than reuse avoided demo token %s", token => {
    expect(generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "avoid", avoid: [token] })).toBeNull();
  });
  it("accepts empty and unrelated avoid lists but rejects unsupported kinds and malformed specs", () => {
    expect(generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "avoid", avoid: [] })).not.toBeNull();
    expect(generateHarmonyTeachingSegment("feeling_explorer", spec, { segmentId: "avoid", avoid: ["", "unrelated scoring token"] })).not.toBeNull();
    expect(generateHarmonyTeachingSegment("support_menu", spec, { segmentId: "wrong-kind" })).toBeNull();
    expect(generateHarmonyTeachingSegment("feeling_explorer", { ...spec, demo: null! }, { segmentId: "malformed" })).toBeNull();
  });
  it("carries no score or mastery fields anywhere", () => {
    const visit = (value: unknown): void => {
      if (!value || typeof value !== "object") return;
      for (const [key, child] of Object.entries(value)) {
        expect(key).not.toMatch(/score|mastery|credit|rubric/i);
        visit(child);
      }
    };
    visit(generate());
  });
});

describe("feeling explorer semantic schema guards", () => {
  const mutations: [string, (s: HarmonyTeachingSegment) => void][] = [
    ["marked label", s => { s.model.guided.choices[1]!.label += " ✓"; }],
    ["marked state", s => { s.model.guided.choices[1]!.state.scene += " correct"; }],
    ["leaked answer flag", s => { Object.assign(s.model.guided.choices[1]!, { isCorrect: true }); }],
    ["leaked state flag", s => { Object.assign(s.model.guided.state, { correct: true }); }],
    ["two satisfying choices", s => { s.model.guided.choices[0]!.state = s.model.guided.choices[1]!.state; s.model.guided.choices[0]!.label = s.model.guided.choices[1]!.label; }],
    ["wrong correct index", s => { s.model.guided.correct = 0; }],
    ["out-of-range correct index", s => { s.model.guided.correct = 99; }],
    ["missing distractor misconception", s => { delete s.model.guided.choices[0]!.misconception; }],
    ["target misconception", s => { s.model.guided.choices[1]!.misconception = "face_proves_feeling"; }],
    ["invented display facts", s => { s.model.guided.state.plausibleWords = ["invented"]; }],
    ["dangling clue reference", s => { s.model.beats[0]!.state.candidates[0]!.supportedBy = ["missing"]; }],
    ["duplicate clue ids", s => { s.model.beats[0]!.state.clues[1]!.id = "clue-0"; }],
    ["unknown vocabulary selection", s => { s.model.beats[0]!.state.selected = { type: "feelings", words: ["invented"] }; }],
    ["false claim truth", s => { s.model.misconception.claimHolds = true; }],
    ["missing why", s => { s.model.beats.forEach(b => { delete b.why; }); }],
    ["duplicate beat ids", s => { s.model.beats[1]!.id = s.model.beats[0]!.id; }],
    ["fresh repeats guided prompt", s => { s.model.misconception.fresh.prompt = s.model.guided.prompt; }],
    ["fresh repeats target", s => { s.model.misconception.fresh = structuredClone(s.model.guided); s.model.misconception.fresh.prompt = "Another scene"; }],
    ["demo repeats answer", s => { s.model.beats[1]!.state = s.model.guided.choices[1]!.state; }],
    ["empty beats", s => { s.model.beats = []; }],
    ["empty choices", s => { s.model.guided.choices = []; }],
    ["speech-only practice", s => { Object.assign(s.model.practice!, { modes: ["spoken"] }); }],
    ["scored payload", s => { Object.assign(s.model, { mastery: 1 }); }],
  ];
  it.each(mutations)("rejects %s", (_, mutate) => {
    const segment = generate();
    mutate(segment);
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
});
