import { describe, expect, it } from "vitest";
import { CHRONO_EXAMPLES } from "../../src/teaching/domains/chrono-examples.js";
import { generateChronoTimeline, attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { chronoSequenceFeedback, chronoTimelineFacts, chronoTimelineModelSchema, chronoTimelineStateSchema } from "../../src/teaching/domains/chrono-timeline.js";
import { isRenderableTeachingSegment, teachingSegmentSchema } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

function lesson(): Lesson {
  return {
    title: "Time order", objective: "Order events", why: "Dates help us order events", already: [],
    byEnd: "Put three events in time order", skillCode: "c3.depth.1.his.1", nextUp: "Try a timeline", homeworkTie: null,
    steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Read the event dates", chunks: ["Use the dates to order the events."] }],
  };
}

describe("chrono timeline", () => {
  for (const [key, example] of Object.entries(CHRONO_EXAMPLES)) {
    it(`${key}: is deterministic, schema-valid, engine-consistent and unscored`, () => {
      const segment = generateChronoTimeline(example, { segmentId: key })!;
      expect(generateChronoTimeline(example, { segmentId: key })).toEqual(segment);
      expect(teachingSegmentSchema.safeParse(segment).success).toBe(true);
      expect(isRenderableTeachingSegment(segment, ["chrono-timeline"])).toBe(true);
      expect(isRenderableTeachingSegment(segment, ["fraction_area"])).toBe(false);
      for (const beat of segment.model.beats.slice(1)) {
        const facts = chronoTimelineFacts(beat.state);
        const focused = facts.events.find((event) => event.focused)!;
        expect(beat.caption).toContain(focused.label);
        expect(beat.caption).toContain(focused.dateLabel);
      }
      for (const task of [segment.model.guided, segment.model.fresh]) {
        const facts = chronoTimelineFacts(task.state);
        expect(task.state.view).toBe("cards");
        expect(task.state.focus).toBeUndefined();
        expect(facts.events.every((event) => !event.focused && event.position === null)).toBe(true);
        expect(task).not.toHaveProperty("correct");
        const right = facts.earliest[0]!;
        expect(chronoSequenceFeedback(task.state, right).accepted).toBe(true);
        const wrong = facts.events.find((event) => event.id !== right)!;
        const feedback = chronoSequenceFeedback(task.state, wrong.id);
        expect(feedback.accepted).toBe(false);
        expect(feedback.explanation).toContain(wrong.dateLabel);
        expect(feedback.explanation).toContain("Use the dates");
        expect(chronoSequenceFeedback(task.state, "missing").explanation).toContain("Choose one");
      }
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct|answer)":/);
      const demoLabels = new Set(segment.model.beats[0]!.state.events.map((event) => event.label));
      expect(segment.model.fresh.state.events.every((event) => !demoLabels.has(event.label))).toBe(true);
      expect(generateChronoTimeline(example, { segmentId: key, avoid: new Set([example.demo.events[0]!.label]) })).toBeNull();
      expect(generateChronoTimeline(example, { segmentId: key, avoid: new Set([String(example.demo.events[0]!.time)]) })).toBeNull();
    });
  }

  it("rejects empty, duplicate, missing-focus, invalid-year and answer-marked states", () => {
    const state = CHRONO_EXAMPLES.personal.demo;
    for (const change of [
      { events: [] }, { events: [state.events[0], state.events[0], state.events[1]] },
      { focus: "missing" }, { events: state.events.map((event) => ({ ...event, time: 0 })) }, { answer: "event-1" },
    ]) expect(chronoTimelineStateSchema.safeParse({ ...state, ...change }).success).toBe(false);
    const model = generateChronoTimeline(CHRONO_EXAMPLES.personal, { segmentId: "strict" })!.model;
    expect(chronoTimelineModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, focus: "event-1" } } }).success).toBe(false);
    expect(chronoTimelineModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "ordered" } } }).success).toBe(false);
  });

  it("handles concurrent dates and intervals across BCE/CE without a year zero", () => {
    const state = structuredClone(CHRONO_EXAMPLES.personal.demo);
    state.view = "ordered";
    state.events = state.events.map((event, index) => ({ ...event, time: index === 0 ? -1 : 1 }));
    const facts = chronoTimelineFacts(state);
    expect(facts.interval).toBe(1);
    expect(facts.latest).toHaveLength(2);
    expect(facts.events.map((event) => event.dateLabel)).toEqual(["1 BCE", "1 CE", "1 CE"]);
  });

  it("attaches only reviewed content to teach steps and preserves authored structured teaching", () => {
    const input = lesson();
    const ctx = { tutorSlug: "chrono", templateId: "chrono-order", skillCode: input.skillCode };
    const attached = attachChronoTeaching(input, ctx);
    expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-timeline");
    expect(input.steps[0]!.teaching).toBeUndefined();
    expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    expect(attachChronoTeaching(input, { ...ctx, tutorSlug: "nova" })).toBe(input);
    expect(attachChronoTeaching(input, { ...ctx, skillCode: "unknown" })).toBe(input);
    expect(attachChronoTeaching({ ...input, steps: [] }, ctx).steps).toEqual([]);
    input.steps.push({ id: "scored", stage: "practice", kind: "mcq", prompt: "Which came first?", choices: [{ t: CHRONO_EXAMPLES.familiar.demo.events[1]!.label, correct: true }] });
    expect(attachChronoTeaching(input, ctx)).toBe(input);
    expect(input.steps[1]!.choices![0]!.correct).toBe(true);
  });
});
