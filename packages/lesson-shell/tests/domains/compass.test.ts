import { describe, expect, it, vi } from "vitest";
import type { Lesson } from "../../src/types.js";
import { teachingSegmentSchema } from "../../src/teaching-segment.js";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { compassTeachingDomain, generateCompassSegment, structuredCompassSpec, type CompassBoundSpec, type CompassSegment } from "../../src/teaching/domains/compass.js";
import { compassCopyContainsAnswer, compassLearnerCopy, compassScoredAnswerTokens } from "../../src/teaching/domains/compass-copy.js";
import * as topics from "../../src/teaching/domains/compass-topic-map.js";

function lesson(): Lesson {
  return { title: "A lesson", objective: "Try a plan", why: "Plans can help", already: [], byEnd: "Explain a plan", skillCode: "unknown", steps: [{ id: "teach", stage: "learn", kind: "teach", prompt: "Watch this example" }], nextUp: "Try another", homeworkTie: null };
}
const context = { tutorSlug: "compass", templateId: "test", graphSkillIds: ["aivo.executive-function.1.collect-three-items"] };
const spec: CompassBoundSpec = { kind: "compass_money_ledger", focus: "total", scenario: "snack-shop", gradeBand: "35" };
function withSpec(value: unknown): Lesson {
  const l = lesson(); Object.assign(l.steps[0]!, { compassSpec: value }); return l;
}

describe("compass teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("compass")?.tutor).toBe("compass");
    expect(getTeachingDomain("compass")?.modelSchemas).toHaveLength(6);
    expect(teachingSegmentSchema.safeParse(generateCompassSegment(spec, { segmentId: "registered" })).success).toBe(true);
  });
  it("prefers structured step or lesson content over graph bindings", () => {
    const l = withSpec(spec), attached = compassTeachingDomain.attach!(l, context)!;
    expect(structuredCompassSpec(l)).toEqual(spec);
    expect((attached.steps[0]!.teaching as unknown as CompassSegment).model.kind).toBe(spec.kind);
    expect(l.steps[0]!.teaching).toBeUndefined();
    const top = lesson(); Object.assign(top, { compassSpec: spec });
    expect((compassTeachingDomain.attach!(top, context)!.steps[0]!.teaching as unknown as CompassSegment).model.kind).toBe(spec.kind);
  });
  it("resolves graph IDs before case-insensitive skill codes, then the lesson code", () => {
    const attached = compassTeachingDomain.attach!(lesson(), { ...context, skillCode: "aivo.life.2.compare-two-prices" })!;
    expect(attached.steps[0]!.teaching!.domain).toBe("executive_function");
    const fallback = compassTeachingDomain.attach!(lesson(), { ...context, graphSkillIds: ["unknown"], skillCode: "AIVO.LIFE.2.COMPARE-TWO-PRICES" })!;
    expect(fallback.steps[0]!.teaching!.domain).toBe("life_skills");
    const ownCode = lesson(); ownCode.skillCode = "AIVO.LIFE.2.COMPARE-TWO-PRICES";
    expect(compassTeachingDomain.attach!(ownCode, { ...context, graphSkillIds: [] })!.steps[0]!.teaching).toBeDefined();
  });
  it("preserves authored teaching and skips the fractions-only teachingModel contract", () => {
    const l = lesson(), teaching = generateCompassSegment(spec, { segmentId: "authored" })!;
    Object.assign(l.steps[0]!, { teaching });
    expect(compassTeachingDomain.attach!(l, context)).toBe(l);
    const worked = lesson(), teachingModel = { version: "worked-model/v1", sentinel: "fraction server content" };
    Object.assign(worked.steps[0]!, { teachingModel });
    expect(compassTeachingDomain.attach!(worked, context)).toBe(worked);
    expect((worked.steps[0] as unknown as { teachingModel: unknown }).teachingModel).toBe(teachingModel);
  });
  it("does not attach to other tutors, assessments, reteach or adaptive follow-ups", () => {
    const l = lesson();
    expect(compassTeachingDomain.attach!(l, { ...context, tutorSlug: "muse" })).toBe(l);
    for (const id of ["teach~reteach", "teach~a2-review"]) {
      const adaptive = lesson(); adaptive.steps[0]!.id = id;
      expect(compassTeachingDomain.attach!(adaptive, context)).toBe(adaptive);
    }
    const assessed = lesson(); assessed.steps[0]!.stage = "practice";
    expect(compassTeachingDomain.attach!(assessed, context)).toBe(assessed);
  });
  it("fails closed for unknown, invalid, conflicting and unresolved bindings", () => {
    expect(compassTeachingDomain.attach!(lesson(), { ...context, graphSkillIds: ["unknown"] })).toBeNull();
    for (const value of [{ ...spec, scenario: "unknown" }, { ...spec, kind: "unknown" }, { ...spec, gradeBand: "ADULT" }, { ...spec, family: "COM-E02" }, { ...spec, focus: "unknown" }]) expect(compassTeachingDomain.attach!(withSpec(value), context)).toBeNull();
    const unresolved: topics.CompassTopicRow = { ...topics.COMPASS_TOPIC_MAP[0]!, status: "unresolved", reason: "No defensible packet binding" };
    expect(generateCompassSegment(unresolved, { segmentId: "unresolved" })).toBeNull();
    const resolve = vi.spyOn(topics, "resolveCompassTopic").mockReturnValue(unresolved);
    try { expect(compassTeachingDomain.attach!(lesson(), context)).toBeNull(); } finally { resolve.mockRestore(); }
    expect(generateCompassSegment(spec, { segmentId: "" })).toBeNull();
  });
  it("extracts scored answers, avoids them throughout demos, and fails closed on exhaustion", () => {
    const initial = generateCompassSegment(spec, { segmentId: "test#teach/auto" })!;
    const answer = initial.model.guided.choices[initial.model.guided.correct]!.label;
    const l = withSpec(spec);
    l.steps.push({ id: "independent", stage: "practice", kind: "pick", prompt: "Do not copy this answer", choices: [{ t: answer, correct: true }, { t: "Wrong", correct: false }] });
    Object.assign(l.steps[1]!, { scene: { answer: { expected: "SCENE-SECRET" } }, solution: "SOLUTION-SECRET" });
    const tokens = compassScoredAnswerTokens(l);
    expect(tokens.has(answer.toLowerCase())).toBe(true);
    expect(tokens.has("scene-secret")).toBe(true);
    expect(tokens.has("solution-secret")).toBe(true);
    const attached = compassTeachingDomain.attach!(l, context);
    expect(attached).not.toBeNull();
    expect(compassCopyContainsAnswer(compassLearnerCopy((attached!.steps[0]!.teaching as unknown as CompassSegment).model), tokens)).toBe(false);
    expect(generateCompassSegment({ kind: "compass_routine_sequence", focus: "next_after_pause", scenario: "bag-bookmark", gradeBand: "35" }, { segmentId: "exhausted", avoid: new Set(["Mia", "Sam", "Owen"]) })).toBeNull();
    expect(compassCopyContainsAnswer(["A book is packed."], new Set(["book"]))).toBe(true);
    expect(compassCopyContainsAnswer(["A booklet is packed."], new Set(["book"]))).toBe(false);
    expect(JSON.stringify(initial)).not.toMatch(/"(score|mastery|points|xp)"/i);
  });
  it("keeps adult identity separate and labels content as explored options", () => {
    const adults = topics.COMPASS_TOPIC_MAP.filter(r => r.adultTransition);
    expect(adults).toHaveLength(2);
    for (const row of adults) {
      expect(row.gradeBand).toBe("ADULT");
      expect(row.scope).toBe("adult_transition");
      if (row.status !== "mapped") throw new Error(row.reason);
      expect(row.spec.gradeBand).toBe("ADULT");
      expect(generateCompassSegment(row, { segmentId: "adult" })!.model.construct).toContain("Explore an adult transition option");
    }
  });
});
