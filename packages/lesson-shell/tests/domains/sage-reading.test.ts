import { describe, expect, it } from "vitest";
import { composeLesson } from "../../src/compose.js";
import { deriveAdaptationProfile } from "../../src/adaptation.js";
import { SAGE_TEMPLATES } from "../../src/templates/sage.js";
import { teachingSegmentSchema } from "../../src/teaching-segment.js";
import { SAGE_MORPHEMES } from "../../src/teaching/domains/sage-content.js";
import { SAGE_MEANING_TEXTS, SAGE_READING_TEXTS, sageGradeBand } from "../../src/teaching/domains/sage-content-reading.js";
import { sageCopyIssues } from "../../src/teaching/domains/sage-copy-lint.js";
import { generateSageSegment, sageModel } from "../../src/teaching/domains/sage-generators.js";
import { clueWordIndices, phraseGroups, readingQuestion, SAGE_READING_MODES } from "../../src/teaching/domains/sage-reading-engine.js";
import { sageSceneSchemaForKind } from "../../src/teaching/domains/sage-schema.js";
import { SAGE_TOPIC_MAP } from "../../src/teaching/domains/sage-topic-map.js";
import type { SageKind } from "../../src/teaching/domains/sage-engine.js";

const family = (kind: string, mode: string) => kind === "phrase_reader" ? "READ-05" : kind === "word_meaning" ? "READ-06" : ["compare_texts", "synthesis"].includes(mode) ? "READ-11" : ["inference", "theme", "character", "point_of_view"].includes(mode) ? "READ-08" : ["main_idea", "text_structure", "text_features", "technical"].includes(mode) ? "READ-09" : ["claim_evidence", "source_credibility", "author_purpose"].includes(mode) ? "READ-10" : mode === "strategy_choice" ? "READ-12" : "READ-07";

describe("Sage grade-banded reading", () => {
  const cases = Object.entries(SAGE_READING_MODES).flatMap(([kind, modes]) => modes.filter((mode) => !mode.startsWith("authored_")).flatMap((mode) => ["1", "4", "7", "11"].map((grade) => ({ kind, mode, grade }))));
  it.each(cases)("models $kind $mode at grade $grade with distinct immutable texts", ({ kind, mode, grade }) => {
    const segment = generateSageSegment({ kind, mode, grade, family: family(kind, mode) }, { segmentId: "reading-test" });
    expect(segment, `${kind}/${mode}/${grade}`).not.toBeNull();
    expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
    const model = sageModel(segment!);
    const states = [model.beats[0]!.state, model.guided.state, model.misconception.fresh.state];
    expect(new Set(states.map((state) => JSON.stringify(state.passages))).size).toBe(3);
    for (const task of [model.guided, model.misconception.fresh]) expect(task.choices[task.correct]!.label).toBe(readingQuestion(kind as SageKind, task.state).answer);
    if (kind === "text_evidence") for (const state of states) {
      const quotes = state.passages!.flatMap((passage) => [passage.title, ...passage.sentences]);
      for (const alternative of readingQuestion("text_evidence", state).alternatives) expect(quotes).toContain(alternative);
    }
    if (model.family === "READ-11") for (const state of states) expect(state.passages).toHaveLength(2);
    for (const mutation of [
      (value: typeof model) => { value.beats[0]!.state.passages![0]!.sentences[0] = "An invented quotation."; },
      (value: typeof model) => { value.beats[2]!.state.highlights = [{ passage: 0, sentence: 99 }]; },
      (value: typeof model) => { value.guided.correct = (value.guided.correct + 1) % value.guided.choices.length; },
    ]) {
      const changed = structuredClone(model); mutation(changed);
      expect(sageSceneSchemaForKind(kind as SageKind).safeParse(changed).success).toBe(false);
    }
  });

  it("keeps phrase boundaries and lexical clues anchored to actual words", () => {
    expect(phraseGroups("")).toEqual([]);
    expect(() => clueWordIndices("A short sentence.", "absent words")).toThrow();
    for (const entry of SAGE_READING_TEXTS) expect(phraseGroups(entry.passage.sentences[0]!).join(" ")).toBe(entry.passage.sentences[0]);
    for (const entry of SAGE_MEANING_TEXTS) expect(clueWordIndices(entry.passage.sentences[0]!, entry.clue).length).toBeGreaterThan(0);
    expect(sageGradeBand("PRE_K")).toBe("K-2");
  });

  it("rotates examples within each family and grade band", () => {
    for (const familyCode of ["READ-05", "READ-06", "READ-07", "READ-08", "READ-09", "READ-10", "READ-11", "READ-12"]) {
      const rows = SAGE_TOPIC_MAP.filter((row) => row.family === familyCode);
      const seen = new Set<string>();
      for (const row of rows) {
        const segment = generateSageSegment(row.spec, { segmentId: row.skillId });
        expect(segment, row.skillId).not.toBeNull();
        seen.add(sageModel(segment!).beats[0]!.state.content);
      }
      expect(seen.size).toBeGreaterThan(1);
    }
  });

  it("fails closed on invalid modes, empty authored text, invalid spans and exhausted safe texts", () => {
    expect(generateSageSegment({ kind: "text_evidence", family: "READ-07", mode: "invented" }, { segmentId: "bad" })).toBeNull();
    expect(generateSageSegment({ kind: "text_evidence", family: "READ-07", mode: "story_map", grade: "1" }, { segmentId: "blocked", avoid: ["because"] })).toBeNull();
    for (const passages of [[], [{ title: "Empty", sentences: [] }], [{ title: "Invalid", sentences: ["A short sentence."] }]]) {
      expect(generateSageSegment({ kind: "text_evidence", family: "READ-07", mode: "authored_locate", source: { passages, query: { sentence: 0, words: [99] } } }, { segmentId: "bad-source" })).toBeNull();
    }
  });

  it.each(SAGE_TEMPLATES)("composes $id with unscored teaching from its own immutable source", (template) => {
    const adaptation = deriveAdaptationProfile({ learnerTenantId: "sage-test", tutorSlug: "sage", brain: null });
    const { lesson } = composeLesson({ template, adaptation, mode: "lesson" });
    const segment = lesson.steps.find((step) => step.teaching)?.teaching;
    expect(segment).toBeDefined();
    expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
    const model = sageModel(segment!);
    expect(model.beats[0]!.state.authored).toBe(true);
    const demonstration = JSON.stringify([...model.beats, ...model.misconception.reteach]).toLowerCase();
    for (const step of template.lesson.steps.filter((step) => step.stage !== "learn")) for (const choice of step.choices ?? []) if (choice.correct) expect(demonstration).not.toContain(choice.t.toLowerCase());
    const original = template.lesson.steps.find((step) => step.visual?.type === "passage")?.visual;
    if (original?.type === "passage") {
      expect(model.kind).toBe("text_evidence");
      for (const sentence of model.beats[0]!.state.passages![0]!.sentences) expect(original.sentences).toContain(sentence);
      expect(model.beats[0]!.state.sentenceNumbers).toEqual([1]);
    } else {
      expect(model.kind).toBe("word_meaning");
      expect(model.beats[0]!.state.units).toEqual(["barely fit"]);
    }
  });
});

describe("Sage copy safeguards", () => {
  it("rejects self-glosses, including unquoted subjects", () => {
    expect(sageCopyIssues('“fair” means “fair”.')).toContain("self-gloss");
    expect(sageCopyIssues('Fair means "fair".')).toContain("self-gloss");
    expect(sageCopyIssues('“fair” means “treating people equally”.')).toEqual([]);
    expect(sageCopyIssues("")).toEqual([]);
    for (const entry of SAGE_MORPHEMES) entry.parts.forEach((part, index) => expect(entry.meanings[index]!.toLowerCase()).not.toBe(part.toLowerCase()));
  });
  it("requires a plain sound cue in early-grade captions", () => {
    expect(sageCopyIssues("Say /æ/.", true)).toContain("sound-without-plain-cue");
    expect(sageCopyIssues("Say /æ/ (“a in map”).", true)).toEqual([]);
    expect(sageCopyIssues("Say /æ/.", false)).toEqual([]);
    const model = sageModel(generateSageSegment({ kind: "sound_boxes", family: "READ-01", mode: "onset_rime", grade: "1" }, { segmentId: "cues" })!);
    for (const beat of [...model.beats, ...model.misconception.reteach]) expect(sageCopyIssues(beat.caption, true)).toEqual([]);
  });
});
