import { describe, expect, it } from "vitest";
import { CHRONO_INQUIRY_TOPICS } from "../../src/teaching/domains/chrono-inquiry-topics.js";
import { chronoClassifySourceStatement, chronoSourceFacts, chronoSourceFeedback, chronoSourceModelSchema, chronoSourceStateSchema, chronoSourceTaskSchema, generateChronoSourceModel } from "../../src/teaching/domains/chrono-source-inquiry.js";
import { generateChronoSourceTopic } from "../../src/teaching/domains/chrono-scene-generators.js";
import { attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

describe("chrono source inquiry", () => {
  it("omits nonclassification statements and rejects both missing classification statements and exposed nonclassification statements", () => {
    const example = Object.values(CHRONO_INQUIRY_TOPICS)[0]!.example;
    const model = generateChronoSourceModel({ ...example, guidedAction: "choose-support" });
    expect(model.guided.statement).toBeUndefined();
    expect(chronoSourceTaskSchema.safeParse({ ...model.guided, statement: model.guided.state.interpretation }).success).toBe(false);
    expect(chronoSourceTaskSchema.safeParse({ ...model.guided, action: "classify-statement" }).success).toBe(false);
    const facts = chronoSourceFacts({ ...example.demo, sources: example.demo.sources.map((source) => ({ ...source, author: "Practice editor", date: "Practice edition", audience: "Learners comparing evidence" })) });
    expect(facts.sources.every((source) => source.byline === "" && source.displayCitation === "" && source.provenanceLabel === "Made-up practice note written for this lesson")).toBe(true);
    const real = chronoSourceFacts({ ...example.demo, sources: example.demo.sources.map((source) => ({ ...source, provenance: "public-domain", author: "An identified author", date: "1900", audience: "Local readers", citation: "A public-domain archive record" })) });
    expect(real.sources[0]!.byline).toBe("An identified author · 1900 · For: Local readers");
    expect(real.sources[0]!.displayCitation).toBe("A public-domain archive record");
    expect(real.sources[0]!.original).toBe(example.demo.sources[0]!.original);
  });
  for (const [id, topic] of Object.entries(CHRONO_INQUIRY_TOPICS)) {
    it(`${id}: preserves originals, separates interpretation, gives specific feedback and stays unscored`, () => {
      const segment = generateChronoSourceTopic(id, { segmentId: "source-test" })!;
      expect(isRenderableTeachingSegment(segment, ["chrono-source-inquiry"])).toBe(true);
      expect(generateChronoSourceTopic(id, { segmentId: "source-test" })).toEqual(segment);
      expect(segment.model.beats.some((beat) => beat.why === topic.example.teachingPoint)).toBe(true);
      for (const beat of segment.model.beats) {
        const facts = chronoSourceFacts(beat.state);
        expect(facts.sources.map((source) => source.original)).toEqual(topic.example.demo.sources.map((source) => source.original));
        expect(facts.sources.every((source) => /made-up|composed/i.test(source.citation))).toBe(true);
        expect(facts.evidence.text).toBe(topic.example.demo.detail.quote);
      }
      for (const task of [segment.model.guided, segment.model.fresh]) {
        expect(task.state.view).toBe("source");
        if (task.action === "classify-statement" && task.statement) {
        const actual = chronoClassifySourceStatement(task.state, task.statement)!;
        expect(chronoSourceFeedback(task.state, task.statement, actual).accepted).toBe(true);
        expect(chronoSourceFeedback(task.state, task.statement, actual === "unknown" ? "observation" : "unknown").accepted).toBe(false);
        expect(chronoSourceFeedback(task.state, task.statement, actual).explanation).toContain(task.state.detail.quote);
        } else {
          expect(task.statement).toBeUndefined();
        }
        expect(task).not.toHaveProperty("correct");
        expect(task).not.toHaveProperty("answer");
      }
      expect(segment.model.fresh.state.sources[0]!.original).not.toBe(segment.model.beats[0]!.state.sources[0]!.original);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct)":/);
      expect(generateChronoSourceTopic(id, { segmentId: "avoid", avoid: new Set([topic.example.demo.detail.quote]) })).toBeNull();
      const copy = segment.model.beats.flatMap((beat) => [beat.caption, beat.why]).join("\n");
      expect(copy).not.toMatch(/\bundefined\b|\bNaN\b|c3\.|aivo\.|CHR-\d|interpretation-as-quotation/);
    });
  }

  it("rejects empty sources, non-verbatim excerpts and answer-revealing views", () => {
    const topic = Object.values(CHRONO_INQUIRY_TOPICS)[0]!;
    const state = topic.example.demo;
    expect(chronoSourceStateSchema.safeParse({ ...state, sources: [] }).success).toBe(false);
    expect(chronoSourceStateSchema.safeParse({ ...state, detail: { ...state.detail, quote: "Not in this source" } }).success).toBe(false);
    expect(chronoSourceStateSchema.safeParse({ ...state, sources: [state.sources[0], state.sources[0]] }).success).toBe(false);
    expect(chronoSourceStateSchema.safeParse({ ...state, answer: "observation" }).success).toBe(false);
    const model = generateChronoSourceModel(topic.example);
    expect(chronoSourceModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "interpretation" } } }).success).toBe(false);
    expect(chronoSourceFeedback(state, "not a statement here", "observation").accepted).toBe(false);
    expect(chronoSourceFeedback(state, state.detail.quote, "invalid").accepted).toBe(false);
    expect(generateChronoSourceTopic("unknown", { segmentId: "unknown" })).toBeNull();
  });

  it("attaches from graph IDs without altering scored steps or authored teaching", () => {
    const id = Object.keys(CHRONO_INQUIRY_TOPICS)[0]!;
    const lesson = { title: "An inquiry", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Read the sources" }] } as Lesson;
    const ctx = { tutorSlug: "chrono", templateId: "source-example", graphSkillIds: [id] };
    const attached = attachChronoTeaching(lesson, ctx);
    expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-source-inquiry");
    expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    expect(lesson.steps[0]!.teaching).toBeUndefined();
  });
});
