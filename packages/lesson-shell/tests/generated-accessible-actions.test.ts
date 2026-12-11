import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { projectLessonForClient } from "../src/answer-key.js";
import {
  carrierAvailable, checkGeneratedActivities, planLessonActivities, realizeGeneratedLesson,
  getActivityTemplate, type LessonActivityPlan, type LessonActivityPlanInput,
} from "../src/generated-activity.js";
import { clientCapabilitiesSchema } from "../src/support-wire.js";
import { lessonSchema } from "../src/types.js";

// Inspect the resolved templates independently of the planner's internal budget check.
const selectionSlotCount = (plan: LessonActivityPlan) =>
  plan.slots.reduce((total, slot) => total + Number(getActivityTemplate(slot.template)?.demand === "selection"), 0);

const { cases } = JSON.parse(readFileSync(new URL("../fixtures/generated-activity-contract.json", import.meta.url), "utf8")) as {
  cases: { input: LessonActivityPlanInput; plan: LessonActivityPlan; example: { steps: Record<string, unknown>[] } }[];
};
const ctx = { tutorSlug: "nova", subject: "Science", skillCode: "S.7" };
const input: LessonActivityPlanInput = {
  tutorSlug: "nova", gradeTarget: "7", deliveryLevel: "7", accessClass: "standard", seed: 0,
  objectiveTexts: ["Put the steps of the investigation in the correct order"],
};
const upgraded = (source: LessonActivityPlanInput) => planLessonActivities({ ...source, accessibleActions: true });

describe("negotiated generated actions", () => {
  it("keeps every original v1 plan, including each alternate, when support is absent or false", () => {
    for (const row of cases) {
      expect(planLessonActivities(row.input)).toEqual(row.plan);
      expect(planLessonActivities({ ...row.input, accessibleActions: false })).toEqual(row.plan);
    }
    expect(clientCapabilitiesSchema.safeParse({ generated_actions: true }).success).toBe(true);
    expect(clientCapabilitiesSchema.safeParse({ generated_actions: "true" }).success).toBe(false);
    expect(clientCapabilitiesSchema.safeParse({ generated_actions: true, arbitrary: true }).success).toBe(false);
  });

  it("restores an actual work surface on both clients and respects scene availability", () => {
    for (const kind of ["order", "manipulate", "ink", "speak"] as const) {
      expect(carrierAvailable(kind, "aac_first", "nova")).toBe("access_surface_unavailable");
      expect(carrierAvailable(kind, "aac_first", "nova", true)).toBeNull();
    }
    expect(carrierAvailable("manipulate", "aac_first", "homework", true)).toBe("carrier_unavailable");
    expect(carrierAvailable("ink", "aac_first", "homework", true)).toBe("carrier_unavailable");
    for (const { input, plan } of cases.filter(c => c.plan.accessClass === "aac_first")) {
      const next = upgraded(input);
      expect(next.slots).toHaveLength(8);
      expect(next.checkSlotId).toBe(plan.checkSlotId);
      expect(selectionSlotCount(next)).toBeLessThan(selectionSlotCount(plan));
      expect(next.slots.some(s => s.alternateOf?.reason === "access_surface_unavailable")).toBe(false);
      if (plan.slots[6]!.alternateOf?.reason === "unscored_construct") expect(next.slots[6]).toEqual(plan.slots[6]);
    }
  });

  it("binds scanned placement and description to the original scoring rules and rejects changed cached modes", () => {
    const source = cases.find(c => c.plan.accessClass === "reduced_choices" && c.plan.slots[4]?.template?.id === "sort-into-groups" && c.plan.slots[5]?.kind === "ink")!;
    const plan = upgraded({ ...source.input, accessClass: "aac_first", profile: { responseMode: "switch" } });
    const fresh = realizeGeneratedLesson(source.example, plan, ctx);
    expect(fresh.problems).toEqual([]);
    const lesson = lessonSchema.parse(fresh.lesson);
    expect(checkGeneratedActivities(lesson, plan, ctx)).toEqual([]);
    for (const index of [4, 5, 6]) {
      const binding = lesson.steps[index]!.activity!.responseBinding;
      expect(binding.modes).toContain("switch");
      expect(binding.preferredMode).toBe("switch");
      expect(binding.scoring).toBe(index === 5 ? "unscored" : "keyed");
      expect(binding.skip).toBe(index === 5);
    }
    expect(lesson.steps[5]!.activity!.accessibleEquivalent.modes).toContain("switch");
    const wire = projectLessonForClient(lesson);
    expect(wire.steps[4]!.activity).not.toHaveProperty("content");
    expect(wire.steps[4]!.activity).not.toHaveProperty("rubric");
    lesson.steps[4]!.activity!.responseBinding.modes = ["tap"];
    expect(checkGeneratedActivities(lesson, plan, ctx).join(" ")).toMatch(/stored work contract/);
  });

  it("keeps the keyed check and both practice slots when the objective requires a worked sequence", () => {
    const old = planLessonActivities(input);
    const next = upgraded(input);
    expect(selectionSlotCount(old)).toBe(3);
    expect(selectionSlotCount(next)).toBe(2);
    expect(next.slots.filter(s => s.id !== "s4")).toEqual(old.slots.filter(s => s.id !== "s4"));
    expect(next.slots[3]).toMatchObject({ id: "s4", role: "guided", stage: "guided", kind: "order" });
    const source = cases.find(c => JSON.stringify(c.plan.slots) === JSON.stringify(old.slots) && c.plan.accessClass === "standard")!;
    const example = structuredClone(source.example);
    example.steps[3] = {
      id: "s4", stage: "guided", kind: "order", activity: { template: "put-in-order@1" },
      prompt: "Arrange the steps for measuring how much a seedling grows.", simplePrompt: "What happens first, next and last?",
      items: [{ t: "Measure it again after a week" }, { t: "Record its starting height" }, { t: "Find the change in height" }],
      answer: [1, 0, 2], hints: ["What do you need before you can compare?", "Which height is available on day one?"],
      anotherWay: "Picture two dated photos of a ruler beside the seedling.", masteryDelta: 8,
    };
    const fresh = realizeGeneratedLesson(example, next, ctx);
    expect(fresh.problems).toEqual([]);
    const lesson = lessonSchema.parse(fresh.lesson);
    expect(checkGeneratedActivities(lesson, next, ctx)).toEqual([]);
    expect(projectLessonForClient(lesson).steps[3]).not.toHaveProperty("answer");
    for (const change of [{ hints: ["Same", "same"] }, { anotherWay: "" }, { answer: [1, 0, 0] }, { answer: [0, 1, 2] }]) {
      const bad = structuredClone(lesson);
      Object.assign(bad.steps[3]!, change);
      expect(checkGeneratedActivities(bad, next, ctx).join(" ")).toMatch(/guided ordering|nothing to order/);
    }
  });

  it("only offers guided ordering when the governing task asks the learner to order", () => {
    for (const objective of [
      "Analyze the investigation data. Do not sequence the steps.",
      "Do not sequence the steps of an investigation",
      "Explain why the steps in the correct order matter to an investigation",
      "Cite evidence from the text about the importance of completing the steps in the correct order",
      "Put the steps aside and list the data in the correct order",
      "Put the steps of an investigation in order to explain the result",
    ]) {
      const source = { ...input, objectiveTexts: [objective] };
      const old = planLessonActivities(source);
      expect(selectionSlotCount(old), objective).toBeGreaterThan(2);
      expect(upgraded(source), objective).toEqual(old);
    }
    for (const objective of [
      "Sequence the steps of an investigation",
      "Put the stages of an investigation in sequence",
      "Arrange the stages of an investigation from first to last",
      "I can put the stages of an investigation in the correct order",
      "The learner will be able to arrange the stages of an investigation chronologically",
    ]) {
      const source = { ...input, objectiveTexts: [objective] };
      const old = planLessonActivities(source);
      const next = upgraded(source);
      expect(old.slots[3]?.kind, objective).toBe("guided");
      expect(next.slots[3]?.kind, objective).toBe("order");
      expect(selectionSlotCount(next), objective).toBe(2);
      expect(next.slots.filter(s => s.id !== "s4"), objective).toEqual(old.slots.filter(s => s.id !== "s4"));
    }
  });

  it("leaves additional selections available when ordering would change the objective", () => {
    for (const objective of ["Use data in order to compare heights", "Analyze the data in a procedure", "Cite evidence from a timeline"]) {
      const source = { ...input, objectiveTexts: [objective, "Put the steps in order"] };
      expect(upgraded(source)).toEqual(planLessonActivities(source));
      expect(selectionSlotCount(upgraded(source))).toBeGreaterThan(2);
    }
  });
});
