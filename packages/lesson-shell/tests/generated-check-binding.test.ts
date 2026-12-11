import { readFileSync } from "node:fs";
import { describe, expect, it } from "vitest";
import { checkGeneratedActivities, realizeGeneratedLesson, type LessonActivityPlan } from "../src/generated-activity.js";

const { cases } = JSON.parse(readFileSync(new URL("../fixtures/generated-activity-contract.json", import.meta.url), "utf8")) as {
  cases: { input: { tutorSlug: string }; plan: LessonActivityPlan; example: unknown }[];
};
const ctx = { tutorSlug: "nova", skillCode: "4.NF.2", subject: "Mathematics" };
const sample = cases.find((item) => item.input.tutorSlug === ctx.tutorSlug && item.plan.accessClass === "standard")!;

describe("the independent check binding", () => {
  it("realizes and rechecks every shared prompt example", () => {
    for (const item of cases) {
      const context = { ...ctx, tutorSlug: item.input.tutorSlug };
      const fresh = realizeGeneratedLesson(structuredClone(item.example), item.plan, context);
      expect(fresh.problems).toEqual([]);
      expect(fresh.lesson).not.toBeNull();
      expect(checkGeneratedActivities(fresh.lesson as never, item.plan, context)).toEqual([]);
    }
  });

  const changes: Record<string, (plan: LessonActivityPlan) => void> = {
    "points at the welcome": (p) => { p.checkSlotId = p.slots[0]!.id; },
    "points at practice": (p) => { p.checkSlotId = p.slots[4]!.id; },
    "is missing": (p) => { p.checkSlotId = "unknown"; },
    "is ambiguous": (p) => { p.slots[4]!.id = p.checkSlotId; },
    "uses the wrong stage": (p) => { p.slots[6]!.stage = p.slots[4]!.stage; },
    "has a second check": (p) => { p.slots[4]!.role = "independent_check"; },
    "uses a guided step": (p) => { Object.assign(p.slots[6]!, { kind: "guided", template: { id: "work-it-together", version: 1 } }); },
    "uses an unscored step": (p) => { Object.assign(p.slots[6]!, { kind: "ink", template: { id: "draw-to-show", version: 1 } }); },
  };
  for (const [label, change] of Object.entries(changes)) {
    it(`rejects a fresh or cached plan that ${label}`, () => {
      const valid = realizeGeneratedLesson(structuredClone(sample.example), sample.plan, ctx);
      expect(valid.problems).toEqual([]);
      expect(valid.lesson).not.toBeNull();
      const plan = structuredClone(sample.plan);
      change(plan);
      const fresh = realizeGeneratedLesson(structuredClone(sample.example), plan, ctx);
      expect(fresh.problems.join(" ")).toMatch(/checkSlotId/);
      expect(fresh.lesson).toBeNull();
      expect(checkGeneratedActivities(valid.lesson as never, plan, ctx).join(" ")).toMatch(/checkSlotId/);
    });
  }
});
