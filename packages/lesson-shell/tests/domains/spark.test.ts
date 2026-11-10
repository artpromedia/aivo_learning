import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { generateSparkSegment, sparkTeachingDomain, structuredSparkSpec } from "../../src/teaching/domains/spark.js";
import { SPARK_TEMPLATES } from "../../src/templates/spark.js";
import { teachingSegmentSchema } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";
import type { FairTestModel } from "../../src/teaching/domains/spark-fair-test.js";
import { sparkScoredAnswerTokens } from "../../src/teaching/domains/spark-answers.js";
import { scoredAnswerTokens } from "../../src/teaching-generators.js";

const spec = { focus: "variables", scenario: "plant-light", gradeBand: "35" } as const;
const ctx = { tutorSlug: "spark", templateId: "synthetic-spark", graphSkillIds: ["aivo.science.5.name-the-variables"] };

describe("spark teaching domain", () => {
  it("collects scored answer tokens locally with the shared collector's semantics", () => {
    const lesson = { steps: [
      ...["mcq", "guided", "order", "speak", "exit", "manipulate"].map((kind, i) => ({ id: `scored-${i}`, stage: "practice", kind, choices: [{ t: "  Bright light! ", correct: true }, { t: "Distractor" }], scene: { answer: { nested: { target: ["−2 cm", { x: 4 }], expected: " 12.5 mL " }, kind: "uncollected" } } })),
      ...["learn", "teach", "reteach", "unscored"].map(id => ({ id, stage: id === "learn" ? "learn" : "practice", kind: id === "teach" ? "teach" : id === "unscored" ? "checkin" : "mcq", choices: [{ t: id, correct: true }] })),
    ] } as unknown as Lesson;
    expect(sparkScoredAnswerTokens(lesson)).toEqual(scoredAnswerTokens(lesson));
    expect([...sparkScoredAnswerTokens(lesson)]).toEqual(expect.arrayContaining(["brightlight", "-2cm", "-2", "4", "12.5ml", "12.5"]));
    expect(sparkScoredAnswerTokens({ steps: [] } as unknown as Lesson).size).toBe(0);
  });
  it("is registered", () => {
    expect(getTeachingDomain("spark")?.tutor).toBe("spark");
    expect(sparkTeachingDomain.modelSchemas).toHaveLength(14);
  });
  it("attaches to the first eligible teach step of a spark template", () => {
    const lesson = structuredClone(SPARK_TEMPLATES[0]!.lesson) as Lesson;
    expect(structuredSparkSpec(lesson)).toBeNull();
    const attached = sparkTeachingDomain.attach!(lesson, ctx)!;
    const step = attached.steps.find(s => s.teaching);
    expect(step?.stage).toBe("learn");
    expect(step?.kind).toBe("teach");
    expect(teachingSegmentSchema.safeParse(step?.teaching).success).toBe(true);
    expect(lesson.steps.every(s => !s.teaching)).toBe(true);
  });
  it("fails closed for unknown or unresolved topics and other tutors, and attaches life science", () => {
    const lesson = structuredClone(SPARK_TEMPLATES[0]!.lesson) as Lesson;
    expect(sparkTeachingDomain.attach!(lesson, { ...ctx, graphSkillIds: ["unknown"] })).toBe(lesson);
    expect(sparkTeachingDomain.attach!(lesson, { ...ctx, tutorSlug: "nova" })).toBe(lesson);
    expect(sparkTeachingDomain.attach!(lesson, { ...ctx, graphSkillIds: ["ngss.3-ls1-1"] })).not.toBe(lesson);
    expect(sparkTeachingDomain.attach!(lesson, { ...ctx, graphSkillIds: ["ngss.hs-ets1-2"] })).toBe(lesson);
  });
  it("regenerates alternate scenarios and returns null when every answer collides", () => {
    const first = generateSparkSegment(spec, { segmentId: "first" })!;
    const model = first.model as unknown as FairTestModel;
    const avoided = new Set([model.guided.choices[model.guided.correct]!.label]);
    const next = generateSparkSegment(spec, { segmentId: "next", avoid: avoided })!;
    const other = next.model as unknown as FairTestModel;
    expect(avoided.has(other.guided.choices[other.guided.correct]!.label)).toBe(false);
    expect(other.guided.state.scenario).not.toBe(model.guided.state.scenario);
    expect(generateSparkSegment({ ...spec, focus: "causation" }, { segmentId: "blocked", avoid: new Set(["A fair comparison"]) })).toBeNull();
    expect(generateSparkSegment({ ...spec, scenario: "not-real" }, { segmentId: "bad" })).toBeNull();
  });
  it("does not replace existing teaching or attach to adaptive/reteach steps", () => {
    const lesson = structuredClone(SPARK_TEMPLATES[0]!.lesson) as Lesson;
    const only = lesson.steps.find(s => s.stage === "learn" && s.kind === "teach")!;
    for (const id of ["x~reteach", "x~a1", "x~a2-new"]) {
      const altered = { ...lesson, steps: [{ ...only, id }] };
      expect(sparkTeachingDomain.attach!(altered, ctx)).toBe(altered);
    }
    const existing = { ...lesson, steps: [{ ...only, teaching: generateSparkSegment(spec, { segmentId: "existing" })! }] };
    expect(sparkTeachingDomain.attach!(existing, ctx)).toBe(existing);
  });
});
