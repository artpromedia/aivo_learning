import { describe, expect, it } from "vitest";
import { getTeachingDomain } from "../../src/teaching/domains/index.js";
import type { Lesson } from "../../src/types.js";

describe("muse teaching domain", () => {
  it("is registered", () => {
    expect(getTeachingDomain("muse")?.tutor).toBe("muse");
  });
  it("preserves an existing teachingModel and only attaches to an untouched step", () => {
    const first = { id: "authored", stage: "learn", kind: "teach", teachingModel: { kind: "authored" } };
    const lesson = { steps: [first, { id: "untouched", stage: "learn", kind: "teach" }] } as unknown as Lesson;
    const context = { tutorSlug: "muse", templateId: "muse", skillCode: "aivo.art.1.ground-sky-line" };
    const attach = getTeachingDomain("muse")!.attach!;
    expect(attach({ ...lesson, steps: [lesson.steps[0]!] }, context)?.steps[0]).toBe(first);
    const result = attach(lesson, context)!;
    expect(result.steps[0]).toBe(first);
    expect(result.steps[1]!.teaching?.version).toBe("teaching-segment/v1");
    expect(lesson.steps[1]!.teaching).toBeUndefined();
  });
});
