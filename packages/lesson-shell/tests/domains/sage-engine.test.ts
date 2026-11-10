import { describe, expect, it } from "vitest";
import { generateSageSegment, sageModel } from "../../src/teaching/domains/sage-generators.js";
import { sageSceneSchemaForKind } from "../../src/teaching/domains/sage-schema.js";
import { printWords, sageAnswer, sageUnits, sageWord, validConstruction } from "../../src/teaching/domains/sage-engine.js";
import { resolveSageTopic } from "../../src/teaching/domains/sage-topic-map.js";
import { sageTeachingDomain } from "../../src/teaching/domains/sage.js";
import type { Lesson } from "../../src/types.js";

describe("SAGE deterministic teaching", () => {
  it("derives sounds, word boundaries and valid constructions", () => {
    expect(sageWord("ship").phonemes).toEqual(["ʃ", "ɪ", "p"]);
    expect(printWords("The dog can run.")).toHaveLength(4);
    expect(printWords("")).toEqual([]);
    expect(validConstruction(["re", "read"])).toBe(true);
    expect(validConstruction(["un", "flower"])).toBe(false);
    expect(() => sageWord("inventedword")).toThrow();
    expect(resolveSageTopic(["unknown"])).toBeNull();
    expect(resolveSageTopic([])).toBeNull();
  });
  it.each([
    ["sound_boxes", "READ-01", "phoneme_segment"],
    ["sound_boxes", "READ-03", "digraph"],
    ["sound_boxes", "WRITE-02", "encode_cvc"],
    ["print_tracker", "READ-02", "word_boundaries"],
    ["morpheme_builder", "READ-04", "prefix"],
  ])("generates %s %s with checked answers", (kind, family, mode) => {
    const segment = generateSageSegment({ kind, family, mode }, { segmentId: "sage-test" });
    expect(segment).not.toBeNull();
    const model = sageModel(segment!);
    expect(model.guided.choices[model.guided.correct]!.label).toBe(sageAnswer(model.kind, model.guided.state));
    for (const mutation of [
      (value: typeof model) => { value.guided.correct = (value.guided.correct + 1) % value.guided.choices.length; },
      (value: typeof model) => { value.misconception.claimHolds = true; },
      (value: typeof model) => { value.beats[1]!.id = value.beats[0]!.id; },
      (value: typeof model) => { value.guided.state.units = ["invented"]; },
      (value: typeof model) => { value.beats[1]!.state.focusIndex = 99; },
      (value: typeof model) => { value.beats[1]!.state.visibleUnits = 99; },
      (value: typeof model) => { value.misconception.reteach[0]!.state.mode = "invented"; },
      (value: typeof model) => { value.guided.state.oral = !value.guided.state.oral; },
    ]) {
      const wrong = structuredClone(model);
      mutation(wrong);
      expect(sageSceneSchemaForKind(model.kind).safeParse(wrong).success).toBe(false);
    }
  });
  it("models separate sounds and tracks each printed word in order", () => {
    const sounds = sageModel(generateSageSegment({ kind: "sound_boxes", family: "READ-01", mode: "phoneme_segment" }, { segmentId: "sounds" })!);
    expect(sounds.beats.slice(1, -1).map((beat) => beat.state.visibleUnits)).toEqual([1, 2, 3]);
    const print = sageModel(generateSageSegment({ kind: "print_tracker", family: "READ-02", mode: "directionality" }, { segmentId: "print" })!);
    expect(print.beats.slice(1, -1).map((beat) => beat.state.focusIndex)).toEqual([0, 1, 2, 3]);
    expect(sageUnits("sound_boxes", { content: "cat", mode: "onset_rime", oral: true })).toEqual(["●", "●"]);
    expect(sageAnswer("sound_boxes", { content: "cat", mode: "onset_rime" })).toBe("/k/ • /æt/");
    expect(sageAnswer("sound_boxes", { content: "dog", mode: "phoneme_substitute" })).toBe("log");
    expect(sageAnswer("sound_boxes", { content: "hen", mode: "rhyme" })).toBe("pen");
  });
  it("fails closed on unsupported kinds and exhausted safe pools", () => {
    expect(generateSageSegment({ kind: "revision_lab", family: "WRITE-12", mode: "literal" }, { segmentId: "unknown" })).toBeNull();
    expect(generateSageSegment({ kind: "sound_boxes", family: "READ-03", mode: "digraph" }, { segmentId: "avoid", avoid: ["fish", "ship", "shop", "chin", "thin"] })).toBeNull();
  });
  it("varies choice position deterministically without changing its engine answer", () => {
    const spec = { kind: "sound_boxes", family: "READ-03", mode: "digraph" };
    const positions = new Set<number>();
    for (const segmentId of ["one", "two", "three", "four"]) {
      const segment = generateSageSegment(spec, { segmentId })!;
      expect(generateSageSegment(spec, { segmentId })).toEqual(segment);
      positions.add(sageModel(segment).guided.correct);
    }
    expect(positions.size).toBeGreaterThan(1);
  });
  it("attaches without mutation, excludes scored words, and preserves authored passage teaching", () => {
    const lesson = { steps: [
      { id: "teach", stage: "learn", kind: "teach" },
      { id: "check", stage: "show", kind: "mcq", choices: [{ t: "map", correct: true }] },
    ] } as unknown as Lesson;
    const ctx = { tutorSlug: "sage", templateId: "lesson", graphSkillIds: ["ccss.ela.k.rf.2d"] };
    const attached = sageTeachingDomain.attach!(lesson, ctx)!;
    expect(attached).not.toBe(lesson);
    expect(lesson.steps[0]!.teaching).toBeUndefined();
    expect(attached.steps[0]!.teaching).toBeDefined();
    expect(JSON.stringify(sageModel(attached.steps[0]!.teaching!).beats)).not.toContain("map");
    expect(sageTeachingDomain.attach!(lesson, { ...ctx, tutorSlug: "nova" })).toBe(lesson);
    expect(sageTeachingDomain.attach!(lesson, { ...ctx, graphSkillIds: [] })).toBe(lesson);
    const passage = { ...lesson, steps: [{ ...lesson.steps[0]!, visual: { type: "passage", sentences: ["A cat can nap."] } }] } as Lesson;
    const passageAttached = sageTeachingDomain.attach!(passage, ctx)!;
    expect(passageAttached.steps[0]!.teaching).toBeDefined();
    expect(passageAttached.steps[0]!.visual).toEqual(passage.steps[0]!.visual);
    for (const id of ["teach~reteach", "teach~a2-next"]) {
      const retry = { ...lesson, steps: [{ ...lesson.steps[0]!, id }] };
      expect(sageTeachingDomain.attach!(retry, ctx)).toBe(retry);
    }
  });
  it.each([
    ...["rhyme", "syllables", "onset_rime", "phoneme_segment", "phoneme_blend", "phoneme_substitute"].map((mode) => ["sound_boxes", "READ-01", mode]),
    ...["cvc_blend", "digraph", "blend_cluster", "silent_e", "vowel_team", "r_controlled", "decodable_sentence"].map((mode) => ["sound_boxes", "READ-03", mode]),
    ...["encode_cvc", "encode_pattern", "spelling_rule"].map((mode) => ["sound_boxes", "WRITE-02", mode]),
    ...["letter_names", "upper_lower", "word_boundaries", "directionality", "book_parts", "punctuation"].map((mode) => ["print_tracker", "READ-02", mode]),
    ...["prefix", "suffix", "root_family", "compound", "syllable_division"].map((mode) => ["morpheme_builder", "READ-04", mode]),
  ])("supports %s %s mode %s", (kind, family, mode) => {
    expect(generateSageSegment({ kind, family, mode }, { segmentId: "mode-test" })).not.toBeNull();
  });
});
