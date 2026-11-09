import { describe, expect, it } from "vitest";
import { HARMONY_GOAL_SPECS, generateHarmonyTeachingSegment, harmonyTeachingSegmentSchema, goalStateFor, goalStateSchema, goalIssues, goalSatisfies, harmonyClaimHolds, harmonyChoiceSatisfies } from "../../src/teaching/domains/harmony.js";

const spec = HARMONY_GOAL_SPECS["aivo.sel.6.plan-week-downtime"]!;
const generate = (s = spec) => generateHarmonyTeachingSegment("goal_plan", s, { segmentId: "goal" })!;
describe("Harmony goal plan", () => {
  it.each(Object.entries(HARMONY_GOAL_SPECS))("generates deterministic unscored teaching for %s", (_, spec) => {
    const segment = generate(spec);
    expect(segment).not.toBeNull();
    expect(segment).toEqual(generate(spec));
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(true);
    for (const task of [segment.model.guided, segment.model.misconception.fresh]) {
      expect(task.choices.map(c => harmonyChoiceSatisfies("goal_plan", task.state, c))).toEqual(task.choices.map((_, i) => i === task.correct));
      for (const choice of task.choices) {
        expect(choice.state.planIssues).toEqual(goalIssues(choice.state));
        expect(choice.state.planWorks).toBe(goalIssues(choice.state).length === 0);
      }
    }
    expect(segment.model.misconception.claimHolds).toBe(harmonyClaimHolds("goal_plan", segment.model.misconception.state));
    expect(JSON.stringify(segment)).not.toMatch(/"(?:score|mastery|credit|rubric)[^"]*"\s*:/i);
    expect(segment.model.practice?.skippable).toBe(true);
    const copy = [segment.model.beats.map(b => b.caption), segment.model.guided.prompt, segment.model.guided.hints, segment.model.guided.right, segment.model.guided.choices.map(c => c.label), segment.model.misconception.feedbackYes, segment.model.misconception.reteach.map(b => b.caption)];
    expect(JSON.stringify(copy)).not.toMatch(/day \d|a target of|\. day /);
    for (const task of [segment.model.guided, segment.model.misconception.fresh]) {
      expect(task.choices[1]!.label).toMatch(/starts Monday, checks progress/);
      expect(task.state.plan.recoveryDays).not.toContain(task.state.plan.checkpoint);
    }
    expect(generateHarmonyTeachingSegment("goal_plan", spec, { segmentId: "avoid", avoid: [spec.demo.goal.toUpperCase()] })).toBeNull();
    expect(generateHarmonyTeachingSegment("goal_plan", spec, { segmentId: "empty", avoid: ["", "unrelated answer"] })).not.toBeNull();
  });
  it.each(["measure", "order", "deadline", "checkpoint", "support", "recovery", "empty"])("checks the %s condition", condition => {
    const state = goalStateFor(spec.demo);
    expect(goalIssues(state)).toEqual([]);
    if (condition === "measure") state.measure.target = 0;
    if (condition === "order") state.plan.steps.reverse();
    if (condition === "deadline") state.plan.steps[0]!.day = state.deadline;
    if (condition === "checkpoint") state.plan.checkpoint = null;
    if (condition === "support") state.plan.support = "";
    if (condition === "recovery") state.plan.recoveryDays = [];
    if (condition === "empty") state.plan.steps = [];
    expect(goalIssues(state).length).toBeGreaterThan(0);
    expect(goalSatisfies(state, state)).toBe(false);
  });
  it.each(["display", "issues", "marked", "leaked", "context", "claim", "empty", "plan label"])("rejects %s inconsistencies", mutation => {
    const segment = generate(), task = segment.model.guided;
    if (mutation === "display") task.state.planWorks = false;
    if (mutation === "issues") task.state.planIssues = ["Invented fact"];
    if (mutation === "marked") task.choices[1]!.label += " ✅";
    if (mutation === "leaked") Object.assign(task.choices[1]!.state.plan, { isCorrect: true });
    if (mutation === "context") task.choices[1]!.state.goal = "Another goal";
    if (mutation === "claim") segment.model.misconception.claimHolds = true;
    if (mutation === "empty") task.choices = [];
    if (mutation === "plan label") task.state.plan.label = "A perfect plan with no steps";
    expect(harmonyTeachingSegmentSchema.safeParse(segment).success).toBe(false);
  });
  it("rejects stale display facts and malformed specs", () => {
    const state = goalStateFor(spec.demo);
    state.plan.checkpoint = null;
    expect(goalStateSchema.safeParse(state).success).toBe(false);
    expect(generateHarmonyTeachingSegment("goal_plan", { ...spec, fresh: null! }, { segmentId: "bad" })).toBeNull();
  });
});
