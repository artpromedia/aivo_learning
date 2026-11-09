import { describe, expect, it } from "vitest";
import { CHRONO_CLAIM_TOPICS } from "../../src/teaching/domains/chrono-claim-topics.js";
import { chronoClaimChoices, chronoClaimFacts, chronoClaimFeedback, chronoClaimModelSchema, chronoClaimStateSchema, generateChronoClaimModel } from "../../src/teaching/domains/chrono-claim-check.js";
import { generateChronoClaimTopic } from "../../src/teaching/domains/chrono-scene-generators.js";
import { attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

describe("chrono media and claim checking", () => {
  for (const [id, topic] of Object.entries(CHRONO_CLAIM_TOPICS)) {
    it(`${id}: keeps originals, derives message features, hides guided analysis and does not score`, () => {
      const segment = generateChronoClaimTopic(id, { segmentId: "claim-test" })!;
      expect(isRenderableTeachingSegment(segment, ["chrono-claim-check"])).toBe(true);
      expect(generateChronoClaimTopic(id, { segmentId: "claim-test" })).toEqual(segment);
      const model = generateChronoClaimModel(topic.example);
      expect(model.beats.some((beat) => beat.why === topic.example.point)).toBe(true);
      expect(chronoClaimFacts(model.beats[1]!.state).records[0]!.original).toBe(topic.example.demo.records[0]!.original);
      expect(chronoClaimFacts(model.beats[1]!.state).records[0]!.roleLabel).toBeTruthy();
      for (const task of [model.guided, model.fresh]) {
        expect(chronoClaimFacts(task.state).records.every((record) => !("roleLabel" in record) && !("tacticLabels" in record))).toBe(true);
        const choices = chronoClaimChoices(task.state);
        expect(choices.some((choice) => chronoClaimFeedback(task.state, choice.id).accepted)).toBe(true);
        expect(choices.some((choice) => !chronoClaimFeedback(task.state, choice.id).accepted)).toBe(true);
        expect(chronoClaimFeedback(task.state, "missing").accepted).toBe(false);
        const explanation = chronoClaimFeedback(task.state, choices[0]!.id).explanation;
        expect(explanation).toContain(task.state.records[0]!.original);
      }
      expect(model.fresh.state.records[0]!.original).not.toBe(model.beats[0]!.state.records[0]!.original);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|correct|answer)":/);
      expect(generateChronoClaimTopic(id, { segmentId: "avoid", avoid: new Set([topic.example.demo.records[0]!.original]) })).toBeNull();
      const lesson = { title: "Message checks", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Inspect the messages" }] } as Lesson;
      const ctx = { tutorSlug: "chrono", templateId: "claim", skillCode: id };
      const attached = attachChronoTeaching(lesson, ctx);
      expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-claim-check");
      expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    });
  }
  it("rejects empty, duplicate, unlabelled, missing-target and revealing task states", () => {
    const example = Object.values(CHRONO_CLAIM_TOPICS)[0]!.example;
    const state = example.demo;
    expect(chronoClaimStateSchema.safeParse({ ...state, records: [] }).success).toBe(false);
    expect(chronoClaimStateSchema.safeParse({ ...state, records: [state.records[0], state.records[0]] }).success).toBe(false);
    expect(chronoClaimStateSchema.safeParse({ ...state, target: "missing" }).success).toBe(false);
    expect(chronoClaimStateSchema.safeParse({ ...state, records: [{ ...state.records[0], citation: "An unlabelled message" }] }).success).toBe(false);
    expect(chronoClaimStateSchema.safeParse({ ...state, answer: "urgency" }).success).toBe(false);
    const model = generateChronoClaimModel(example);
    expect(chronoClaimModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "analysis" } } }).success).toBe(false);
    expect(chronoClaimModelSchema.safeParse({ ...model, fresh: { ...model.fresh, state } }).success).toBe(false);
    expect(generateChronoClaimTopic("unknown", { segmentId: "unknown" })).toBeNull();
  });
});
