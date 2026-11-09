import { describe, expect, it } from "vitest";
import { teachingSegmentSchema, isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { SAGE_KINDS, type SageKind, type SageState } from "../../src/teaching/domains/sage-engine.js";
import { SAGE_LETTERS } from "../../src/teaching/domains/sage-content-writing.js";
import { generateSageSegment, sageModel } from "../../src/teaching/domains/sage-generators.js";
import { sageSceneSchemaForKind } from "../../src/teaching/domains/sage-schema.js";
import { applyRevision, assemblePlan, revisionDiff, sentenceComplete, SAGE_WRITING_MODES, writingBoard, writingDraftSeed, writingQuestion } from "../../src/teaching/domains/sage-writing-engine.js";
import { sageCopyIssues } from "../../src/teaching/domains/sage-copy-lint.js";

const family = (kind: string, mode: string) => kind === "letter_formation" ? "WRITE-01" : kind === "sentence_builder" ? "WRITE-03" : kind === "revision_lab" ? "WRITE-12" : ({ plan: "WRITE-04", narrative: "WRITE-05", informational: "WRITE-06", procedural: "WRITE-06", opinion: "WRITE-07", argument: "WRITE-07", poetry: "WRITE-08", script: "WRITE-08", source_use: "WRITE-09", source_quote: "WRITE-09", source_paraphrase: "WRITE-09", source_citation: "WRITE-09", functional: "WRITE-10", multimodal: "WRITE-11" } as Record<string, string>)[mode]!;
const cases = Object.entries(SAGE_WRITING_MODES).flatMap(([kind, modes]) => modes.flatMap((mode) => [0, 1, 2].flatMap((variant) => ["1", "11"].map((grade) => ({ kind, mode, variant, grade })))));

describe("Sage writing studios", () => {
  it.each(cases)("derives $kind/$mode example $variant at grade $grade", ({ kind, mode, variant, grade }) => {
    const segment = generateSageSegment({ kind, mode, family: family(kind, mode), variant, grade }, { segmentId: "writing-test" });
    expect(segment, `${kind}/${mode}/${variant}`).not.toBeNull();
    expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(isRenderableTeachingSegment(segment, SAGE_KINDS)).toBe(true);
    const model = sageModel(segment!);
    const copy = [...model.beats, ...model.misconception.reteach].flatMap((beat) => [beat.caption, beat.why ?? ""]);
    for (const task of [model.guided, model.misconception.fresh]) copy.push(task.prompt, task.right, ...task.hints, ...task.choices.map((choice) => choice.label));
    for (const text of copy) { expect(text.length).toBeLessThanOrEqual(280); expect(sageCopyIssues(text)).toEqual([]); expect(text).not.toContain('.”.'); expect(text).not.toMatch(/undefined|NaN|\[object|READ-\d|WRITE-\d|[a-z]_[a-z]|\b[a-z]+[A-Z][a-z]+\b/); }
    expect(model.beats.length).toBeGreaterThanOrEqual(3);
    expect(new Set([model.beats[0]!.state.content, model.guided.state.content, model.misconception.fresh.state.content]).size).toBe(3);
    for (const task of [model.guided, model.misconception.fresh]) expect(task.choices[task.correct]!.label).toBe(writingQuestion(kind as SageKind, task.state).answer);
    expect(model.misconception.fresh.action).toBe("draft");
    expect(model.misconception.fresh.draftSeed).toBe(writingDraftSeed(kind as SageKind, model.misconception.fresh.state));
    for (const mutate of [
      (value: typeof model) => { value.beats[0]!.state.board!.after = "An invented derived draft."; },
      (value: typeof model) => { value.beats[0]!.state.board!.rows[0]!.text = "A substituted note."; },
      (value: typeof model) => { value.guided.correct = (value.guided.correct + 1) % value.guided.choices.length; },
      (value: typeof model) => { value.misconception.claimHolds = true; },
      (value: typeof model) => { value.misconception.fresh.draftSeed = "A substituted seed."; },
    ]) { const changed = structuredClone(model); mutate(changed); expect(sageSceneSchemaForKind(kind as SageKind).safeParse(changed).success).toBe(false); }
    if (kind === "writing_planner") {
      expect(model.themes!.map((theme) => theme.interest)).toEqual(["plain", "space"]);
      expect(model.themes![0]!.seed).not.toBe(model.themes![1]!.seed);
      for (const theme of model.themes!) {
        expect(theme.topic).toBe(theme.state.board!.heading);
        expect(theme.seed).toBe(writingDraftSeed("writing_planner", theme.state));
        expect(theme.checklist).toEqual(theme.state.board!.checklist);
      }
      const changed = structuredClone(model); changed.themes![1]!.state.board!.source = { title: "Invented source", quote: "Invented claim." };
      expect(sageSceneSchemaForKind("writing_planner").safeParse(changed).success).toBe(false);
    }
  });
  it("derives starts, directions, completeness, plan order and actual revision differences", () => {
    for (const letter of SAGE_LETTERS) for (const stroke of letter.strokes) expect(stroke.start).toEqual(stroke.points[0]);
    expect(sentenceComplete([])).toBe(false);
    expect(sentenceComplete([{ role: "subject", text: "The fox" }])).toBe(false);
    expect(sentenceComplete([{ role: "subject", text: "The fox" }, { role: "predicate", text: "waiting", finite: false }])).toBe(false);
    expect(sentenceComplete([{ role: "subject", text: "The fox" }, { role: "predicate", text: "waited", finite: true }])).toBe(true);
    expect(assemblePlan("narrative", ["A beginning.", "An action.", "An ending."])).toBe("A beginning. An action. An ending.");
    expect(revisionDiff("", "")).toEqual([]);
    expect(revisionDiff("same", "same")).toEqual([]);
    expect(revisionDiff("one cat", "one quiet cat")).toEqual([{ from: "", to: "quiet " }]);
    for (const mode of SAGE_WRITING_MODES.revision_lab) {
      const state: SageState = { mode, content: `${mode}:0` };
      const revision = applyRevision(state);
      expect(revision.before).not.toBe(revision.after);
      expect(writingBoard("revision_lab", state).changes).toEqual(revisionDiff(revision.before, revision.after));
    }
  });
  it.each([0, 1, 2])("models lowercase starts and saved practice seeds for example %s", (variant) => {
    const segment = generateSageSegment({ kind: "letter_formation", family: "WRITE-01", mode: "stroke_order", letterCase: "lower", variant }, { segmentId: "small-letters" });
    expect(segment).not.toBeNull();
    const model = sageModel(segment!);
    expect(model.beats[0]!.state.board!.heading).toMatch(/^Lowercase/);
    expect(model.misconception.fresh.draftSeed).toMatch(/^[lti]$/);
  });
  it("fails closed on missing slots, invalid operations, unknown examples and scored-token collisions", () => {
    expect(() => assemblePlan("narrative", [])).toThrow();
    expect(() => assemblePlan("narrative", ["A.", "", "C."])).toThrow();
    expect(() => writingQuestion("revision_lab", { content: "add_detail:9", mode: "add_detail" })).toThrow();
    for (const spec of [
      { kind: "writing_planner", family: "WRITE-05", mode: "invented" },
      { kind: "writing_planner", family: "WRITE-05", mode: "narrative", slotIndex: 9 },
      { kind: "writing_planner", family: "WRITE-07", mode: "narrative" },
      { kind: "sentence_builder", family: "WRITE-03", mode: "complete_sentence" },
    ]) expect(generateSageSegment(spec, { segmentId: "unsafe", avoid: ["the"] })).toBeNull();
  });
});
