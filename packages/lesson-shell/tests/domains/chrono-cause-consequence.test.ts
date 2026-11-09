import { describe, expect, it } from "vitest";
import { CHRONO_HISTORY_TOPICS } from "../../src/teaching/domains/chrono-history-topics.js";
import { chronoCauseFacts, chronoCauseFeedback, chronoCauseModelSchema, chronoCauseStateSchema, generateChronoCauseModel } from "../../src/teaching/domains/chrono-cause-consequence.js";
import { generateChronoCauseTopic } from "../../src/teaching/domains/chrono-scene-generators.js";
import { attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

describe("chrono cause and consequence", () => {
  for (const [id, topic] of Object.entries(CHRONO_HISTORY_TOPICS)) {
    if (topic.kind !== "chrono-cause-consequence") continue;
    it(`${id}: derives connections, models mechanisms, conceals conclusions and stays unscored`, () => {
      const segment = generateChronoCauseTopic(id, { segmentId: "cause-test" })!;
      const model = generateChronoCauseModel(topic.example);
      expect(segment.model).toEqual(model);
      expect(isRenderableTeachingSegment(segment, ["chrono-cause-consequence"])).toBe(true);
      expect(generateChronoCauseTopic(id, { segmentId: "cause-test" })).toEqual(segment);
      expect(model.beats.some((beat) => beat.why)).toBe(true);
      const links = chronoCauseFacts(model.beats[1]!.state).links;
      expect(links.some((link) => link.relationLabel === "Helped bring about")).toBe(true);
      expect(links.some((link) => link.relationLabel === "Came earlier; cause not established")).toBe(true);
      for (const task of [model.guided, model.fresh]) {
        const link = task.state.links[task.linkIndex]!;
        const facts = chronoCauseFacts(task.state);
        expect(task.state.focusLink).toBeUndefined();
        expect(facts.links.every((entry) => !("relationLabel" in entry) && !("mechanism" in entry) && !entry.focused)).toBe(true);
        expect(chronoCauseFeedback(task.state, task.linkIndex, link.relation).accepted).toBe(true);
        expect(chronoCauseFeedback(task.state, task.linkIndex, link.relation === "contributes" ? "sequence-only" : "contributes").accepted).toBe(false);
        expect(chronoCauseFeedback(task.state, task.linkIndex, link.relation).explanation).toContain(link.evidence);
      }
      expect(model.fresh.state.events.every((event) => !model.beats[0]!.state.events.some((other) => other.label === event.label))).toBe(true);
      const contrast = model.beats[0]!.state.links.find((link) => link.relation === "sequence-only")!;
      expect(model.misconception.explanation).toContain(model.beats[0]!.state.events.find((event) => event.id === contrast.from)!.label);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct|answer)":/);
      expect(generateChronoCauseTopic(id, { segmentId: "avoid", avoid: new Set([topic.example.demo.events[0]!.label]) })).toBeNull();
      const copy = [...model.beats, ...model.misconception.reteach].flatMap((beat) => [beat.caption, beat.why]).join("\n");
      expect(copy).not.toMatch(/undefined|NaN|CHR-\d|aivo\.|c3\.|before-means-because|sequence-only/);
      expect(model.beats[0]!.state.context).toContain("Composed teaching summary");
    });
  }

  it("rejects empty graphs, missing mechanisms, broken references, revealing task views and reused fresh events", () => {
    const topic = CHRONO_HISTORY_TOPICS["aivo.social-studies.5.revolution-causes"]!;
    if (topic.kind !== "chrono-cause-consequence") throw new Error("Expected cause example");
    const state = topic.example.demo;
    expect(chronoCauseStateSchema.safeParse({ ...state, events: [], links: [] }).success).toBe(false);
    expect(chronoCauseStateSchema.safeParse({ ...state, events: [...state.events, state.events[0]] }).success).toBe(false);
    expect(chronoCauseStateSchema.safeParse({ ...state, links: [{ ...state.links[0], from: "missing" }, ...state.links.slice(1)] }).success).toBe(false);
    expect(chronoCauseStateSchema.safeParse({ ...state, links: [{ ...state.links[0], mechanism: undefined }, ...state.links.slice(1)] }).success).toBe(false);
    expect(chronoCauseStateSchema.safeParse({ ...state, links: [...state.links.slice(0, 2), { ...state.links[2], mechanism: "An invented reason" }] }).success).toBe(false);
    expect(chronoCauseStateSchema.safeParse({ ...state, focusLink: 99 }).success).toBe(false);
    expect(chronoCauseStateSchema.safeParse({ ...state, answer: "contributes" }).success).toBe(false);
    const model = generateChronoCauseModel(topic.example);
    expect(chronoCauseModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "connections" } } }).success).toBe(false);
    expect(chronoCauseModelSchema.safeParse({ ...model, fresh: { ...model.fresh, state } }).success).toBe(false);
    expect(chronoCauseFeedback(state, 99, "contributes").accepted).toBe(false);
    expect(generateChronoCauseTopic("unknown", { segmentId: "unknown" })).toBeNull();
    expect(() => generateChronoCauseModel({ ...topic.example, demo: { ...state, links: state.links.slice(0, 2) } })).toThrow("sequence-only contrast");
  });

  it("attaches cause models and preserves existing authored teaching", () => {
    const lesson = { title: "A policy and a response", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Read the dated accounts" }] } as Lesson;
    const ctx = { tutorSlug: "chrono", templateId: "cause-example", skillCode: "aivo.social-studies.5.revolution-causes" };
    const attached = attachChronoTeaching(lesson, ctx);
    expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-cause-consequence");
    expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    expect(lesson.steps[0]!.teaching).toBeUndefined();
  });
});
