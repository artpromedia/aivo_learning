import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import type { Lesson, Step } from "../../src/types.js";
import { generateHarmonyTeachingSegment, HARMONY_FEELING_SPECS, harmonyTeachingSegmentSchema } from "../../src/teaching/domains/harmony.js";

const skill = "aivo.sel.3.two-feelings-at-once";
const context = { tutorSlug: "harmony", templateId: "harmony-test", graphSkillIds: [skill] };
function lesson(): Lesson {
  return {
    title: "Feelings", objective: "Notice clues", why: "Words help", already: [], byEnd: "Try words", skillCode: skill,
    nextUp: "Practice", homeworkTie: null,
    steps: [
      { id: "teach", kind: "teach", stage: "learn", title: "Notice", chunks: [] } as unknown as Step,
      { id: "task", kind: "quiz", stage: "practice", choices: [{ id: "a", t: "unrelated answer", correct: true }] } as unknown as Step,
    ],
  };
}

describe("harmony teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("harmony")?.tutor).toBe("harmony");
  });
  it("registers its model schema and attaches to a graph skill", () => {
    const domain = getTeachingDomain("harmony")!;
    expect(domain.modelSchemas).toHaveLength(12);
    const source = lesson();
    const result = domain.attach!(source, context)!;
    expect(result).not.toBe(source);
    expect(harmonyTeachingSegmentSchema.safeParse(result.steps[0]!.teaching).success).toBe(true);
    expect(source.steps[0]!.teaching).toBeUndefined();
    expect(result.steps[1]).toBe(source.steps[1]);
  });
  it("resolves skillCode without graphSkillIds", () => {
    const result = getTeachingDomain("harmony")!.attach!(lesson(), { ...context, graphSkillIds: [], skillCode: skill })!;
    expect(result.steps[0]!.teaching).toBeDefined();
  });
  it.each([
    ["aivo.sel.k.ask-to-join-play", "consent_check"],
    ["aivo.sel.3.agreed-listening-signal", "conversation_repair"],
    ["aivo.social.9.respond-to-disclosure", "perspective_board"],
    ["aivo.sel.3.apologize-and-repair", "negotiation_table"],
    ["aivo.sel.3.two-solutions-first", "decision_board"],
    ["aivo.sel.4.name-learning-needs", "request_composer"],
    ["aivo.sel.6.check-before-sharing", "share_check"],
    ["aivo.sel.3.compare-setting-rules", "setting_guide"],
  ])("attaches %s through its new kind", (id, kind) => {
    const result = getTeachingDomain("harmony")!.attach!(lesson(), { ...context, graphSkillIds: [id] })!;
    const segment = harmonyTeachingSegmentSchema.parse(result.steps[0]!.teaching);
    expect(segment.model.kind).toBe(kind);
  });
  it("keeps structured lesson teaching rather than replacing or adding to it", () => {
    const source = lesson();
    source.steps[0]!.teaching = generateHarmonyTeachingSegment("feeling_explorer", HARMONY_FEELING_SPECS[skill]!, { segmentId: "authored" }) as unknown as Step["teaching"];
    source.steps.push({ ...source.steps[0]!, id: "second-teach", teaching: undefined });
    expect(getTeachingDomain("harmony")!.attach!(source, context)).toBe(source);
  });
  it("fails closed for unknown and wrong tutor contexts", () => {
    const source = lesson(), attach = getTeachingDomain("harmony")!.attach!;
    expect(attach(source, { ...context, graphSkillIds: ["missing"] })).toBe(source);
    expect(attach(source, { ...context, tutorSlug: "echo" })).toBe(source);
    expect(attach({ ...source, steps: [] }, context)?.steps).toEqual([]);
  });
  it("does not attach to adaptive or reteach steps", () => {
    for (const id of ["teach~reteach", "teach~a2-explain"]) {
      const source = lesson();
      source.steps[0]!.id = id;
      expect(getTeachingDomain("harmony")!.attach!(source, context)).toBe(source);
    }
  });
  it.each([undefined, null, { authored: true }])("preserves a step carrying teachingModel %j", teachingModel => {
    const source = lesson();
    Object.assign(source.steps[0]!, { teachingModel });
    const attach = getTeachingDomain("harmony")!.attach!;
    expect(attach(source, context)).toBe(source);
    source.steps.push({ ...lesson().steps[0]!, id: "later-teach" });
    const result = attach(source, context)!;
    expect(result.steps[0]).toBe(source.steps[0]);
    expect(result.steps[2]!.teaching).toBeDefined();
  });
  it("excludes later correct answers and scene answers from demonstrations", () => {
    const source = lesson();
    source.steps[1]!.choices![0]!.t = "excited";
    expect(getTeachingDomain("harmony")!.attach!(source, context)).toBe(source);
    const sceneSource = lesson();
    sceneSource.steps[1]!.scene = { answer: { text: "nervous" } } as unknown as Step["scene"];
    expect(getTeachingDomain("harmony")!.attach!(sceneSource, context)).toBe(sceneSource);
  });
});
