import { describe, expect, it } from "vitest";
import { vigorTeachingDomain, generateVigorSegment, structuredVigorSpec } from "../../src/teaching/domains/vigor.js";
import { vigorScoredAnswerTokens } from "../../src/teaching/domains/vigor-copy.js";
import type { Lesson } from "../../src/types.js";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";

describe("vigor teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("vigor")?.tutor).toBe("vigor");
  });
});

const spec = { kind: "movement_pathway", focus: "pathway", scenario: "open-court", gradeBand: "35" } as const;
it("attaches to the first eligible step and prefers structured content", () => {
  const lesson = { steps: [{ id: "teach", stage: "learn", kind: "teach", vigorSpec: spec }, { id: "second", stage: "learn", kind: "teach" }] } as unknown as Lesson;
  const context = { tutorSlug: "vigor", templateId: "test" } as Parameters<NonNullable<typeof vigorTeachingDomain.attach>>[1];
  expect(structuredVigorSpec(lesson)).toEqual(spec);
  const attached = vigorTeachingDomain.attach!(lesson, context);
  expect(attached.steps[0]!.teaching?.domain).toBe("pe_health");
  expect(attached.steps[1]!.teaching).toBeUndefined();
  expect(lesson.steps[0]!.teaching).toBeUndefined();
  expect(vigorTeachingDomain.attach!(lesson, { ...context, tutorSlug: "muse" })).toBe(lesson);
  expect(vigorTeachingDomain.attach!({ steps: [] } as unknown as Lesson, context).steps).toEqual([]);
});
it("fails closed for unknown content and avoided answers; retries alternatives", () => {
  expect(generateVigorSegment({ ...spec, focus: "unknown" }, { segmentId: "bad" })).toBeNull();
  expect(generateVigorSegment({ ...spec, scenario: "unknown" }, { segmentId: "bad" })).toBeNull();
  expect(generateVigorSegment(spec, { segmentId: "avoid", avoid: new Set(["Straight", "Angled", "Zigzag"]) })).toBeNull();
  expect(generateVigorSegment(spec, { segmentId: "retry", avoid: new Set(["Straight"]) })).not.toBeNull();
});
it("collects scored answers without learning steps", () => {
  const lesson = { steps: [
    { id: "teach", stage: "learn", kind: "teach", choices: [{ t: "Straight", correct: true }] },
    { id: "practice", stage: "practice", kind: "mcq", choices: [{ t: "Angled", correct: true }], scene: { answer: { target: { count: 4 } } } },
  ] } as unknown as Lesson;
  expect(vigorScoredAnswerTokens(lesson)).toEqual(new Set(["angled", "4"]));
  expect(vigorScoredAnswerTokens({ steps: [] } as unknown as Lesson)).toEqual(new Set());
});
it("preserves server teaching models and attaches only to a later eligible step", () => {
  for (const version of ["teaching-program/v1", "worked-model/v1"]) {
    const serverStep = { id: "server", stage: "learn", kind: "teach", vigorSpec: spec, teachingModel: { version } };
    const lesson = { steps: [serverStep, { id: "later", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    const context = { tutorSlug: "vigor", templateId: "guard" } as Parameters<NonNullable<typeof vigorTeachingDomain.attach>>[1];
    const result = vigorTeachingDomain.attach!(lesson, context);
    expect(result.steps[0]).toBe(serverStep);
    expect(result.steps[0]!.teaching).toBeUndefined();
    expect(result.steps[1]!.teaching?.domain).toBe("pe_health");
    const onlyServer = { ...lesson, steps: [lesson.steps[0]!] };
    expect(vigorTeachingDomain.attach!(onlyServer, context)).toBe(onlyServer);
  }
});
