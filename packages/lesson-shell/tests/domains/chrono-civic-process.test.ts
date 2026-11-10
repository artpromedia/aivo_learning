import { describe, expect, it } from "vitest";
import { CHRONO_CIVIC_TOPICS } from "../../src/teaching/domains/chrono-civic-topics.js";
import { CHRONO_FIRST_AMENDMENT, chronoCivicExample } from "../../src/teaching/domains/chrono-civic-examples.js";
import { chronoCivicChoices, chronoCivicFacts, chronoCivicFeedback, chronoCivicModelSchema, chronoCivicStateSchema, generateChronoCivicModel } from "../../src/teaching/domains/chrono-civic-process.js";
import { generateChronoCivicTopic } from "../../src/teaching/domains/chrono-scene-generators.js";
import { attachChronoTeaching } from "../../src/teaching/domains/chrono-generators.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

describe("chrono public roles, rights and supplied civic procedures", () => {
  for (const [id, topic] of Object.entries(CHRONO_CIVIC_TOPICS)) {
    it(`${id}: deterministic registered teaching, derived choices, hidden decisions and fresh content`, () => {
      const segment = generateChronoCivicTopic(id, { segmentId: "civic" })!;
      expect(isRenderableTeachingSegment(segment, ["chrono-civic-process"])).toBe(true);
      expect(generateChronoCivicTopic(id, { segmentId: "civic" })).toEqual(segment);
      const model = generateChronoCivicModel(topic.example);
      expect(model.beats.some((beat) => beat.why === topic.example.point)).toBe(true);
      expect(JSON.stringify(segment)).not.toMatch(/"(?:answer|correct|score|mastery|credit)":/);
      for (const task of [model.guided, model.fresh]) {
        const facts = chronoCivicFacts(task.state);
        expect(facts).not.toHaveProperty("winnerIds");
        expect(facts).not.toHaveProperty("fittingPolicyIds");
        expect(facts).not.toHaveProperty("nextId");
        expect(facts.steps.every((step) => !("actorLabel" in step))).toBe(true);
        expect(chronoCivicChoices(task.state).some((choice) => chronoCivicFeedback(task.state, choice.id).accepted)).toBe(true);
        expect(chronoCivicChoices(task.state).some((choice) => !chronoCivicFeedback(task.state, choice.id).accepted)).toBe(true);
        expect(chronoCivicFeedback(task.state, "missing").accepted).toBe(false);
        for (const provision of facts.provisions ?? []) expect(provision.original).toBe(CHRONO_FIRST_AMENDMENT);
      }
      expect(model.fresh.state.scenario.description).not.toBe(model.beats[0]!.state.scenario.description);
      expect(generateChronoCivicTopic(id, { segmentId: "avoid", avoid: new Set([topic.example.demo.scenario.description]) })).toBeNull();
      const lesson = { title: "Civic practice", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Read the supplied process" }] } as Lesson;
      const ctx = { tutorSlug: "chrono", templateId: "civic", graphSkillIds: [id] };
      const attached = attachChronoTeaching(lesson, ctx);
      expect(attached.steps[0]!.teaching?.model.kind).toBe("chrono-civic-process");
      expect(attachChronoTeaching(attached, ctx)).toBe(attached);
    });
  }
  it("computes a majority, a tie, an empty ballot box and no fabricated winner", () => {
    const state = structuredClone(CHRONO_CIVIC_TOPICS["aivo.social-studies.k.token-class-vote"]!.example.demo);
    expect(chronoCivicFacts({ ...state, view: "decision" }).winnerIds).toEqual(["approve"]);
    state.vote.options[0]!.votes = 2;
    expect(chronoCivicFacts({ ...state, view: "decision" }).winnerIds).toEqual([]);
    for (const option of state.vote.options) option.votes = 0;
    expect(chronoCivicFacts({ ...state, view: "decision" }).winnerIds).toEqual([]);
    expect(chronoCivicFeedback(state, "no-single-winner").accepted).toBe(true);
    state.vote = { method: "majority", eligible: 10, options: [{ id: "a", label: "A", votes: 4 }, { id: "b", label: "B", votes: 3 }, { id: "c", label: "C", votes: 3 }] };
    expect(chronoCivicFacts({ ...state, view: "decision" }).winnerIds).toEqual([]);
  });
  it("checks all policy criteria, including a case where none fits", () => {
    const example = chronoCivicExample("An accessible route", "A cheaper plan can still fail the stated access criterion.", "town", "compare-policy", ["Plan access to a garden.", "Plan access to a reading space.", "Plan access to a play space."]);
    const model = generateChronoCivicModel(example);
    expect(chronoCivicFeedback(model.guided.state, "access-plan").accepted).toBe(true);
    expect(chronoCivicFeedback(model.guided.state, "stairs-plan").accepted).toBe(false);
    const state = structuredClone(model.fresh.state);
    state.policy!.budget = 0;
    expect(chronoCivicFeedback(state, "none-fits").accepted).toBe(true);
  });
  it("rejects missing roles, impossible ballots, empty records and leaked derived views", () => {
    const state = Object.values(CHRONO_CIVIC_TOPICS)[0]!.example.demo;
    expect(chronoCivicStateSchema.safeParse({ ...state, actors: [] }).success).toBe(false);
    expect(chronoCivicStateSchema.safeParse({ ...state, steps: [] }).success).toBe(false);
    expect(chronoCivicStateSchema.safeParse({ ...state, scenario: { ...state.scenario, stepId: "missing" } }).success).toBe(false);
    expect(chronoCivicStateSchema.safeParse({ ...state, vote: { ...state.vote, eligible: 1 } }).success).toBe(false);
    expect(chronoCivicStateSchema.safeParse({ ...state, answer: "nurse" }).success).toBe(false);
    const model = generateChronoCivicModel(Object.values(CHRONO_CIVIC_TOPICS)[0]!.example);
    expect(chronoCivicModelSchema.safeParse({ ...model, guided: { ...model.guided, state: { ...model.guided.state, view: "decision" } } }).success).toBe(false);
    expect(chronoCivicModelSchema.safeParse({ ...model, fresh: { ...model.fresh, state } }).success).toBe(false);
    expect(generateChronoCivicTopic("missing", { segmentId: "missing" })).toBeNull();
  });
});
