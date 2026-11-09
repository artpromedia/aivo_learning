import { describe, expect, it } from "vitest";
import { teachingSegmentSchema, isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import { SAGE_KINDS, type SageKind, type SageState } from "../../src/teaching/domains/sage-engine.js";
import { SAGE_LETTERS } from "../../src/teaching/domains/sage-content-writing.js";
import { generateSageSegment, sageModel } from "../../src/teaching/domains/sage-generators.js";
import { sageSceneSchemaForKind } from "../../src/teaching/domains/sage-schema.js";
import { applyRevision, assemblePlan, revisionDiff, sentenceComplete, singularPresent, SAGE_WRITING_MODES, writingBoard, writingDraftSeed, writingQuestion } from "../../src/teaching/domains/sage-writing-engine.js";
import { sageCopyIssues, sageWhyIssues } from "../../src/teaching/domains/sage-copy-lint.js";
import { bandPlan, writingGradeBand } from "../../src/teaching/domains/sage-content-writing-bands.js";
import { SAGE_TOPIC_MAP } from "../../src/teaching/domains/sage-topic-map.js";

const family = (kind: string, mode: string) => kind === "letter_formation" ? "WRITE-01" : kind === "sentence_builder" ? "WRITE-03" : kind === "revision_lab" ? "WRITE-12" : ({ plan: "WRITE-04", narrative: "WRITE-05", informational: "WRITE-06", procedural: "WRITE-06", opinion: "WRITE-07", argument: "WRITE-07", poetry: "WRITE-08", script: "WRITE-08", source_use: "WRITE-09", source_quote: "WRITE-09", source_paraphrase: "WRITE-09", source_citation: "WRITE-09", functional: "WRITE-10", multimodal: "WRITE-11" } as Record<string, string>)[mode]!;
const cases = Object.entries(SAGE_WRITING_MODES).flatMap(([kind, modes]) => modes.flatMap((mode) => [0, 1, 2].flatMap((variant) => ["1", "4", "7", "11"].map((grade) => ({ kind, mode, variant, grade })))));

describe("Sage writing studios", () => {
  it.each(cases)("derives $kind/$mode example $variant at grade $grade", ({ kind, mode, variant, grade }) => {
    const segment = generateSageSegment({ kind, mode, family: family(kind, mode), variant, grade }, { segmentId: "writing-test" });
    expect(segment, `${kind}/${mode}/${variant}`).not.toBeNull();
    expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
    expect(isRenderableTeachingSegment(segment, SAGE_KINDS)).toBe(true);
    const model = sageModel(segment!);
    expect(sageWhyIssues([...model.beats, ...model.misconception.reteach])).toEqual([]);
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
  it("keeps every older sentence, planner and revision row out of the early corpus", () => {
    const rows = SAGE_TOPIC_MAP.filter((row) => ["sentence_builder", "writing_planner", "revision_lab"].includes(row.kind) && Number(row.grade) >= 6);
    expect(rows.length).toBeGreaterThan(0);
    for (const row of rows) {
      const segment = generateSageSegment(row.spec, { segmentId: row.skillId });
      expect(segment, row.skillId).not.toBeNull();
      const model = sageModel(segment!);
      for (const state of [...model.beats.map((beat) => beat.state), model.guided.state, model.misconception.fresh.state, ...model.themes?.map((theme) => theme.state) ?? []]) expect(state.content.startsWith(`${writingGradeBand(row.grade)}:`), row.skillId).toBe(true);
      const changed = structuredClone(model); changed.grade = "1";
      expect(sageSceneSchemaForKind(row.kind as SageKind).safeParse(changed).success).toBe(false);
    }
  });
  it("rejects internal names, quoted role enums and Why lines copied from captions", () => {
    expect(sageCopyIssues("The SAGE practice card.")).toContain("internal-name");
    expect(sageCopyIssues("Put it in “Reason”.")).toContain("quoted-slot-enum");
    for (const quote of ["'Action'", '"Ending"', "‘Reason’"]) expect(sageCopyIssues(`Put it in ${quote}.`)).toContain("quoted-slot-enum");
    expect(sageCopyIssues("Put it in the reason section.")).toEqual([]);
    expect(sageWhyIssues([{ caption: "Add a place.", why: "Add a place." }])).toEqual(["why-repeats-caption"]);
    expect(sageWhyIssues([{ caption: "First notice this.", why: "Then move it." }, { caption: "Then move it." }])).toEqual(["why-repeats-caption"]);
    expect(sageWhyIssues([{ caption: "Add a place.", why: "Readers need to picture the location." }])).toEqual([]);
  });
  it("keeps banded source attribution, paraphrase meaning and revision rationale explicit", () => {
    expect(writingGradeBand()).toBe("K-2");
    expect(() => writingGradeBand("unknown")).toThrow();
    expect(() => bandPlan("9-12", "invented", 0)).toThrow();
    for (const band of ["3-5", "6-8", "9-12"] as const) for (const index of [0, 1, 2, 3]) {
      const plan = bandPlan(band, "source_use", index);
      expect(plan.source!.title).toMatch(/Fictional practice: .+, .+, \d{4}-\d{2}-\d{2}$/);
      expect(plan.notes[2]).toContain("fictional practice source");
      expect(plan.paraphrase).not.toBe(plan.source!.quote);
    }
    const pronoun = applyRevision({ content: "9-12:feedback_to_revision:0", mode: "feedback_to_revision" });
    expect(pronoun.after).toMatch(/^After the review group met/);
    expect(pronoun.why).toContain("either group");
    const claim = applyRevision({ content: "9-12:word_choice:0", mode: "word_choice" });
    expect(claim.before).toContain("Everyone agrees"); expect(claim.after).not.toContain("Everyone agrees");
    expect(claim.why).toContain("consensus");
    expect(["sketch", "assess", "study", "review"].map(singularPresent)).toEqual(["sketches", "assesses", "studies", "reviews"]);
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
