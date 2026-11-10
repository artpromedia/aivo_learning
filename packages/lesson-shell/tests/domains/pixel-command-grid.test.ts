import { describe, expect, it } from "vitest";
import { generatePixelSegment, pixelTeachingDomain, pixelScoredAnswers, PENDING_KINDS } from "../../src/teaching/domains/pixel.js";
import { commandGridModelSchema, deriveGridState, gridAnswer, gridClaimHolds, type CommandGridModel } from "../../src/teaching/domains/pixel-grid-model.js";
import { GRID_SCENARIOS, GRID_FOCUSES, type GridFocus } from "../../src/teaching/domains/pixel-grid-scenarios.js";
import { gridMisconceptions, normalizePixelAnswer } from "../../src/teaching/domains/pixel-grid-generator.js";
import { gridPose, runCommandGrid } from "../../src/teaching/domains/pixel-command-grid.js";
import { PIXEL_TOPIC_MAP, type PixelSpec } from "../../src/teaching/domains/pixel-topic-map.js";
import { isRenderableTeachingSegment } from "../../src/teaching-segment.js";
import type { Lesson } from "../../src/types.js";

const rows = PIXEL_TOPIC_MAP.filter(row => row.kind === "command_grid");
function generated(focus: GridFocus = "follow-cards", segmentId = "grid-test", band: PixelSpec["gradeBand"] = "prek2"): CommandGridModel {
  const segment = generatePixelSegment({ kind: "command_grid", focus, scenario: focus === "sequence" ? "two-cards-home" : "parcel-corner", gradeBand: band }, { segmentId });
  expect(isRenderableTeachingSegment(segment)).toBe(true);
  return commandGridModelSchema.parse(segment!.model);
}

describe("command grid teaching", () => {
  it("is implemented, deterministic and renderable for every C01 row", () => {
    expect(rows).toHaveLength(8);
    expect(PENDING_KINDS).not.toContain("command_grid");
    for (const row of rows) {
      const a = generatePixelSegment(row, { segmentId: row.skillId });
      expect(a).toEqual(generatePixelSegment(row, { segmentId: row.skillId }));
      expect(isRenderableTeachingSegment(a), row.skillId).toBe(true);
      expect(commandGridModelSchema.safeParse(a?.model).success).toBe(true);
    }
  });
  it.each(GRID_FOCUSES)("%s derives all presentation facts, answers and the claim from bounded typed data", focus => {
    const model = generated(focus);
    expect(model.beats.length).toBeGreaterThanOrEqual(2);
    expect(model.beats.length).toBeLessThanOrEqual(8);
    expect(model.beats.some(b => b.why)).toBe(true);
    const states = [...model.beats.map(b => b.state), model.guided.state, model.misconception.state, ...model.misconception.reteach.map(b => b.state), model.misconception.fresh.state];
    for (const state of states) expect(state.derived).toEqual(deriveGridState(state));
    for (const task of [model.guided, model.misconception.fresh]) {
      expect(task.choices).toHaveLength(3);
      expect(task.choices[task.correct]!.label).toBe(gridAnswer(task.state, task.ask));
      expect(task.state.cursor).toBe(0);
      expect(task.state.derived.trace).toEqual([]);
      expect(task.state.derived.pose).toBe(gridPose(task.state.program.start, task.state.squareLabels));
      expect(task.state.derived).not.toHaveProperty("answer");
      expect(task.state.derived).not.toHaveProperty("reachedGoal");
      if (task.ask === "landing" || task.ask === "checkpoint") expect(task.state.goal).toBeNull();
      else {
        expect(task.state.program.commands).toEqual([]);
        expect(task.state.derived.commands).toEqual([]);
        expect(task.state.candidates).toHaveLength(3);
        expect(new Set(task.state.derived.routes)).toEqual(new Set(task.choices.map(c => c.label)));
      }
      expect(task.choices.filter(c => c.feedback)).toHaveLength(2);
      expect(task.choices[task.correct]).not.toHaveProperty("feedback");
    }
    expect(gridMisconceptions(focus)).toHaveLength(2);
    expect(model.misconception.claimHolds).toBe(gridClaimHolds(model.misconception.state));
    expect(model.misconception.claimHolds).toBe(false);
    const [before, after] = model.misconception.reteach;
    expect(before!.state.derived.position.x).toBe(after!.state.derived.position.x);
    expect(before!.state.derived.position.y).toBe(after!.state.derived.position.y);
    expect(before!.state.derived.position.heading).not.toBe(after!.state.derived.position.heading);
    expect(model.guided.state).not.toEqual(model.misconception.fresh.state);
    expect(gridAnswer(model.guided.state, model.guided.ask)).not.toBe(gridAnswer(model.misconception.fresh.state, model.misconception.fresh.ask));
    expect(model.themes?.filter(t => t.variant === "plain")).toHaveLength(1);
    expect(model).not.toHaveProperty("score");
    expect(model).not.toHaveProperty("evidence");
    expect(model).not.toHaveProperty("mastery");
  });
  it("defines executable worlds with goals, obstacles and partitioned cards", () => {
    for (const scenario of GRID_SCENARIOS) {
      const result = runCommandGrid(scenario.program);
      expect(result.position).toMatchObject(scenario.goal);
      expect(result.blocked).toBe(0);
      expect(scenario.program.obstacles).toBeDefined();
    }
    const program = { width: 3, height: 2, start: { x: 0, y: 0, heading: "east" as const }, obstacles: [{ x: 1, y: 0 }], commands: [{ op: "move" as const, steps: 2 }] };
    expect(runCommandGrid(program).position).toEqual(program.start);
    expect(runCommandGrid(program).blocked).toBe(2);
    expect(() => runCommandGrid(program, 1)).toThrow();
  });
  it.each(["prek2", "35", "68", "912"] as const)("uses consistent square labels for %s in states, choices and copy", band => {
    const model = generated("follow-cards", "labels", band), early = band === "prek2" || band === "35";
    expect(model.beats[0]!.state.derived.pose).toBe(early ? "A1 →" : "(0, 0) →");
    for (const state of [...model.beats, ...model.misconception.reteach].map(b => b.state)) {
      expect(state.derived.cells[2]!.label).toBe(early ? "C1" : "(2, 0)");
      for (const row of state.derived.trace) expect(row.pose).toBe(gridPose(row.position, state.squareLabels));
    }
    for (const task of [model.guided, model.misconception.fresh]) for (const choice of task.choices) expect(choice.label).toMatch(early ? /^[A-G][1-7] [→↓←↑]$/ : /^\(\d, \d\) [→↓←↑]$/);
    if (early) expect(JSON.stringify([model.beats.map(b => b.caption), model.misconception.feedbackYes, model.misconception.feedbackNo, model.guided.choices])).not.toMatch(/\(\d, \d\)/);
    const tampered = structuredClone(model);
    tampered.beats[0]!.state.derived.cells[0]!.label = "Wrong square";
    expect(commandGridModelSchema.safeParse(tampered).success).toBe(false);
    expect(normalizePixelAnswer("(2, 3) ↓")).toBe(normalizePixelAnswer("C4 ↓"));
  });
  it("rejects tampered engine facts, claims, choices, leaked state and duplicate themes", () => {
    const changes: ((model: CommandGridModel) => void)[] = [
      m => { m.beats[1]!.state.derived.pose = "(6, 5) ↑"; },
      m => { m.beats[1]!.state.derived.position.x += 1; },
      m => { m.beats[1]!.state.derived.trace[0]!.position.x += 1; },
      m => { m.beats[1]!.state.derived.commands[0]!.notation = "wait"; },
      m => { m.guided.correct = (m.guided.correct + 1) % 3; },
      m => { m.guided.state.cursor = 1; m.guided.state.derived = deriveGridState(m.guided.state); },
      m => { m.misconception.claimHolds = true; },
      m => { m.misconception.fresh = structuredClone(m.guided); },
      m => { m.themes!.push(m.themes![0]!); },
      m => { m.beats.forEach(b => delete b.why); },
    ];
    for (const change of changes) { const m = generated(); change(m); expect(commandGridModelSchema.safeParse(m).success).toBe(false); }
    const route = generated("plan");
    route.guided.state.program.commands = structuredClone(GRID_SCENARIOS.find(s => s.id === "garden-corner")!.program.commands);
    route.guided.state.parts = [{ from: 1, to: 3 }];
    route.guided.state.derived = deriveGridState(route.guided.state);
    expect(commandGridModelSchema.safeParse(route).success).toBe(false);
  });
  it("honors normalized scored answers and fails closed when all safe examples are exhausted", () => {
    const row = rows.find(row => row.status === "mapped" && row.spec.focus === "follow-cards")!;
    const base = commandGridModelSchema.parse(generatePixelSegment(row, { segmentId: "avoid" })!.model);
    const avoided = gridAnswer(base.guided.state, base.guided.ask);
    const segment = generatePixelSegment(row, { segmentId: "avoid", avoid: new Set([` ${avoided.toUpperCase()} `]) });
    expect(segment).not.toBeNull();
    const model = commandGridModelSchema.parse(segment!.model);
    for (const task of [model.guided, model.misconception.fresh]) expect(normalizePixelAnswer(gridAnswer(task.state, task.ask))).not.toBe(normalizePixelAnswer(avoided));
    for (const beat of [...model.beats, ...model.misconception.reteach]) expect(normalizePixelAnswer(beat.state.derived.pose)).not.toBe(normalizePixelAnswer(avoided));
    const all = new Set(GRID_SCENARIOS.map(s => gridPose(s.program.start)));
    expect(generatePixelSegment(row, { segmentId: "exhausted", avoid: all })).toBeNull();
  });
  it("fails closed on unsupported scenarios/focuses and attaches without evidence or overwriting authored content", () => {
    const row = rows[0]!;
    if (row.status !== "mapped") throw new Error("Expected mapped C01 row");
    expect(generatePixelSegment({ ...row.spec, scenario: "missing" }, { segmentId: "missing" })).toBeNull();
    expect(generatePixelSegment({ ...row.spec, focus: "missing" }, { segmentId: "missing" })).toBeNull();
    const lesson = { steps: [{ id: "learn", kind: "teach", stage: "learn" }, { id: "practice", kind: "check", stage: "apply", choices: [{ t: "(6, 5) ↑", correct: true }] }] } as unknown as Lesson;
    expect(pixelScoredAnswers(lesson)).toContain(normalizePixelAnswer("(6, 5) ↑"));
    const attached = pixelTeachingDomain.attach!(lesson, { tutorSlug: "pixel", templateId: "test", graphSkillIds: [row.skillId] });
    expect(attached.steps[1]).toBe(lesson.steps[1]);
    expect(attached.steps[0]?.teaching).toBeDefined();
    expect(lesson.steps[0]?.teaching).toBeUndefined();
    expect(pixelTeachingDomain.attach!(attached, { tutorSlug: "pixel", templateId: "test", graphSkillIds: [row.skillId] })).toBe(attached);
    expect(pixelTeachingDomain.attach!({ steps: [] } as unknown as Lesson, { tutorSlug: "pixel", templateId: "empty", graphSkillIds: [row.skillId] }).steps).toEqual([]);
  });
});
