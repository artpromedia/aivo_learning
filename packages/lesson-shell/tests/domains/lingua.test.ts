import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import { generateLinguaTeachingSegment, LINGUA_SPECS, linguaTeachingSegmentSchema, linguaDisplay, linguaChoiceSatisfies, linguaTeachingDomain } from "../../src/teaching/domains/lingua.js";
import type { Lesson } from "../../src/types.js";

const specs = Object.values(LINGUA_SPECS);
const make = (index = 0) => generateLinguaTeachingSegment(specs[index]!.kind, specs[index]!, { segmentId: "test" })!;

describe("lingua teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("lingua")?.tutor).toBe("lingua");
  });
  it.each(specs)("generates deterministic, engine-checked $kind content", spec => {
    const a = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "same" });
    expect(a).not.toBeNull();
    expect(a).toEqual(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "same" }));
    expect(linguaTeachingSegmentSchema.safeParse(a).success).toBe(true);
    for (const task of [a!.model.guided, a!.model.misconception.fresh]) {
      expect(task.choices.filter(c => linguaChoiceSatisfies(c.state))).toHaveLength(1);
      expect(task.choices[task.correct]!.state.display).toEqual(linguaDisplay(task.choices[task.correct]!.state));
      for (const c of task.choices) expect(JSON.stringify(c.state)).not.toMatch(/"(?:correct|answer|score|mastery|satisfies|isCorrect)"/);
    }
    expect(JSON.stringify(a)).not.toMatch(/"(?:score|mastery)"/);
  });
  it.each(specs)("rejects demo collisions for $kind", spec => {
    const avoided = spec.demo.options[1]!.message;
    const collided = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "avoid", avoid: [avoided] });
    // A spec with an authored parallel serves that instead, without the answer.
    if (spec.parallels?.length) expect(JSON.stringify(collided).toLocaleLowerCase("es")).not.toContain(avoided.toLocaleLowerCase("es"));
    else expect(collided).toBeNull();
    expect(generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "empty", avoid: ["", "  "] })).not.toBeNull();
  });
  it.each([0, 1])("rejects forged schema fields for example %i", index => {
    const segment = make(index);
    const check = (change: (s: ReturnType<typeof make>) => void) => {
      const copy = structuredClone(segment); change(copy);
      expect(linguaTeachingSegmentSchema.safeParse(copy).success).toBe(false);
    };
    check(s => { s.model.guided.correct = 0; });
    check(s => { s.model.guided.choices[0]!.state.display.message = "A forged label"; });
    check(s => { s.model.misconception.claimHolds = true; });
    check(s => { s.model.beats = []; });
    check(s => { s.model.guided.choices[0]!.state.options[0]!.evidence = 999; });
    check(s => { s.model.misconception.fresh = s.model.guided; });
    expect(linguaTeachingSegmentSchema.safeParse({ ...segment, score: 1 }).success).toBe(false);
  });
  it.each(specs)("interest context cannot alter Spanish for $kind", spec => {
    const segment = generateLinguaTeachingSegment(spec.kind, spec, { segmentId: "bridges" })!;
    const plain = structuredClone(segment); delete plain.model.bridges;
    const spanish = (s: typeof segment) => [...s.model.beats, ...s.model.misconception.reteach].flatMap(b => b.state.lines.map(l => l.text)).concat([s.model.guided, s.model.misconception.fresh].flatMap(t => [...t.state.lines.map(l => l.text), ...t.choices.map(c => c.label)]));
    for (const bridge of segment.model.bridges!) expect(spanish({ ...segment, model: { ...segment.model, bridges: [bridge] } })).toEqual(spanish(plain));
  });
  it("attaches only to Lingua's first eligible unstructured teach step and fails closed", () => {
    const lesson = { steps: [{ id: "learn", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    const ctx = { tutorSlug: "lingua", templateId: "test", graphSkillIds: ["aivo.world-languages.1.ask-answer-names"] };
    const attached = linguaTeachingDomain.attach!(lesson, ctx)!;
    expect(attached.steps[0]!.teaching).toBeTruthy();
    expect(linguaTeachingDomain.attach!(lesson, { ...ctx, tutorSlug: "echo" })).toBe(lesson);
    expect(linguaTeachingDomain.attach!(lesson, { ...ctx, graphSkillIds: ["unknown"] })).toBe(lesson);
    expect(linguaTeachingDomain.attach!(attached, ctx)).toBe(attached);
    const structured = { ...lesson, steps: [{ ...lesson.steps[0]!, scene: {} }] } as Lesson;
    expect(linguaTeachingDomain.attach!(structured, ctx)).toBe(structured);
    const programmed = { ...lesson, steps: [{ ...lesson.steps[0]!, teachingModel: { version: "worked-model/v1" } }] } as unknown as Lesson;
    expect(linguaTeachingDomain.attach!(programmed, ctx)).toBe(programmed);
    const empty = { ...lesson, steps: [] };
    expect(linguaTeachingDomain.attach!(empty, ctx)).toBe(empty);
    const collision = { ...lesson, steps: [...lesson.steps, { id: "quiz", stage: "practice", kind: "choice", choices: [{ correct: true, t: "Me llamo Luis." }] }] } as unknown as Lesson;
    expect(linguaTeachingDomain.attach!(collision, ctx)).toBe(collision);
  });
});
