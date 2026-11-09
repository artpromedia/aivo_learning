import { describe, expect, it } from "vitest";
import { CHRONO_GEOGRAPHY_TOPICS } from "../../src/teaching/domains/chrono-geography-topics.js";
import { chronoMapChoices, chronoMapFacts, chronoMapFeedback, chronoMapFindingIds, chronoMapModelSchema, chronoMapStateSchema, generateChronoMapModel } from "../../src/teaching/domains/chrono-place-map.js";
import { generateChronoMapTopic } from "../../src/teaching/domains/chrono-scene-generators.js";
import { attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

describe("chrono schematic place maps", () => {
  for (const [id, topic] of Object.entries(CHRONO_GEOGRAPHY_TOPICS)) {
    it(`${id}: derives map labels and guided findings without scores or answer marks`, () => {
      const model = generateChronoMapModel(topic.example);
      const segment = generateChronoMapTopic(id, { segmentId: "map-test" })!;
      expect(isRenderableTeachingSegment(segment, ["chrono-place-map"])).toBe(true);
      expect(generateChronoMapTopic(id, { segmentId: "map-test" })).toEqual(segment);
      expect(model.beats.some((beat) => beat.why === topic.example.teachingPoint)).toBe(true);
      const facts = chronoMapFacts(model.beats[0]!.state);
      expect(facts.northLabel).toBe("North is up");
      for (const place of facts.places) expect(place.screenY).toBe(100 - place.y);
      for (const task of [model.guided, model.fresh]) {
        const choices = chronoMapChoices(task.state);
        const choice = choices.find((entry) => chronoMapFeedback(task.state, entry.id).accepted)!.id;
        expect(chronoMapFeedback(task.state, choice).accepted).toBe(true);
        const wrong = choices.find((entry) => !chronoMapFeedback(task.state, entry.id).accepted);
        if (wrong) expect(chronoMapFeedback(task.state, wrong.id).accepted).toBe(false);
        expect(chronoMapFeedback(task.state, "not-a-choice").accepted).toBe(false);
        expect(chronoMapFacts(task.state)).not.toHaveProperty("direction");
        expect(task).not.toHaveProperty("correct");
        expect(task.state.view).toBe("map");
      }
      expect(model.fresh.state.places.map((place) => place.label)).not.toEqual(topic.example.demo.places.map((place) => place.label));
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct|answer)":/);
      expect(generateChronoMapTopic(id, { segmentId: "avoid", avoid: new Set([topic.example.demo.places[0]!.label]) })).toBeNull();
      expect(model.beats.map((beat) => `${beat.caption} ${beat.why ?? ""}`).join("\n")).not.toMatch(/\bundefined\b|\bNaN\b|c3\.|aivo\.|CHR-\d/);
    });
  }

  it("rejects empty maps, broken routes, nonfinite coordinates and revealing views", () => {
    const example = Object.values(CHRONO_GEOGRAPHY_TOPICS)[0]!.example;
    const state = example.demo;
    for (const change of [
      { places: [] }, { reference: "missing" }, { target: state.reference },
      { routes: [{ from: "missing", to: "place-1", mode: "Walk", evidence: "A route" }] },
      { places: state.places.map((place) => ({ ...place, x: NaN })) }, { answer: "north" },
    ]) expect(chronoMapStateSchema.safeParse({ ...state, ...change }).success).toBe(false);
    const model = generateChronoMapModel(example);
    expect(chronoMapModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "direction" } } }).success).toBe(false);
    expect(generateChronoMapTopic("unknown", { segmentId: "unknown" })).toBeNull();
    expect(chronoMapFindingIds(state)).toEqual([]);
  });

  it("uses increases, not later totals, when comparing dated layers", () => {
    const state = structuredClone(CHRONO_GEOGRAPHY_TOPICS["aivo.social-studies.8.rails-redraw-map"]!.example.demo);
    state.question = { kind: "compare-values", prompt: "Which place gained the most households?" };
    state.places[0]!.value = 100;
    state.places[0]!.earlierValue = 99;
    state.places[1]!.value = 50;
    state.places[1]!.earlierValue = 10;
    state.places[2]!.value = 20;
    state.places[2]!.earlierValue = 15;
    expect(chronoMapFindingIds(state)).toEqual(["place-2"]);
    expect(chronoMapFeedback(state, "place-1").accepted).toBe(false);
  });

  it("attaches a map by canonical skill code and preserves authored models", () => {
    const skillCode = Object.keys(CHRONO_GEOGRAPHY_TOPICS)[0]!;
    const lesson = { title: "Map reading", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Read the key" }] } as Lesson;
    const ctx = { tutorSlug: "chrono", templateId: "map-example", skillCode };
    const attached = attachChronoTeaching(lesson, ctx);
    expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-place-map");
    expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    expect(lesson.steps[0]!.teaching).toBeUndefined();
  });
});
