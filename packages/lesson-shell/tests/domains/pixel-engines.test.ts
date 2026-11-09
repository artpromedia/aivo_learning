import { describe, expect, it } from "vitest";
import { runCommandGrid, type GridProgram } from "../../src/teaching/domains/pixel-command-grid.js";
import { runTextTrace, type PixelExpression, type PixelInstruction } from "../../src/teaching/domains/pixel-text-trace.js";
import { runBlockEvents } from "../../src/teaching/domains/pixel-block-events.js";
import { runDebugTests } from "../../src/teaching/domains/pixel-debug-test.js";

const literal = (value: number | string | boolean): PixelExpression => ({ type: "literal", value });
const variable = (name: string): PixelExpression => ({ type: "variable", name });
const input: PixelExpression = { type: "input", index: 0 };
const plus = (left: PixelExpression, right: PixelExpression): PixelExpression => ({ type: "binary", operator: "add", left, right });
const increment: PixelInstruction = { op: "set", name: "score", value: plus(variable("score"), literal(1)) };

describe("pixel command grid interpreter", () => {
  const grid: GridProgram = { width: 4, height: 3, start: { x: 0, y: 0, heading: "east" }, commands: [{ op: "move", steps: 2 }, { op: "turn", direction: "right" }, { op: "move", steps: 1 }] };
  it("traces position and heading without mutating the instruction data", () => {
    const before = structuredClone(grid), result = runCommandGrid(grid);
    expect(result.position).toEqual({ x: 2, y: 1, heading: "south" });
    expect(result.moves).toBe(3);
    expect(result.trace.map(row => row.notation)).toEqual(["move 2", "turn right", "move 1"]);
    expect(result).toEqual(runCommandGrid(grid));
    expect(grid).toEqual(before);
  });
  it("keeps no-ops, waits and boundary collisions explicit", () => {
    const result = runCommandGrid({ ...grid, commands: [{ op: "move", steps: 0 }, { op: "wait" }, { op: "turn", direction: "left" }, { op: "move", steps: 2 }] });
    expect(result.moves).toBe(0);
    expect(result.blocked).toBe(2);
    expect(result.trace).toHaveLength(4);
    expect(result.position).toEqual({ x: 0, y: 0, heading: "north" });
  });
  it("handles empty commands and rejects invalid starts, commands and budgets", () => {
    expect(runCommandGrid({ ...grid, commands: [] })).toEqual({ trace: [], position: grid.start, moves: 0, blocked: 0, steps: 0 });
    expect(() => runCommandGrid({ ...grid, start: { ...grid.start, x: 5 } })).toThrow("Start is outside");
    expect(() => runCommandGrid(grid, 1)).toThrow("step limit");
    expect(() => runCommandGrid(grid, 0)).toThrow("Invalid step limit");
    expect(() => runCommandGrid({ ...grid, commands: [{ op: "move", steps: -1 }] })).toThrow();
  });
});

describe("pixel text trace interpreter", () => {
  const instructions: PixelInstruction[] = [
    { op: "set", name: "score", value: input },
    { op: "repeat", count: 3, body: [increment] },
    { op: "print", value: variable("score") },
  ];
  it("executes assignments, input, repeats and output with immutable snapshots", () => {
    const program = { instructions, inputs: [2] }, before = structuredClone(program);
    const result = runTextTrace(program);
    expect(result.console).toEqual([5]);
    expect(result.trace.map(row => row.variables.score)).toEqual([2, 2, 3, 4, 5, 5]);
    expect(result.trace[2]?.line).toBe("2.1");
    expect(result).toEqual(runTextTrace(program));
    expect(program).toEqual(before);
  });
  it("distinguishes assignment, typed equality and both branches", () => {
    const condition: PixelExpression = { type: "binary", operator: "equal", left: input, right: literal(2) };
    const instructions: PixelInstruction[] = [{ op: "if", condition, then: [{ op: "print", value: literal("same") }], otherwise: [{ op: "print", value: literal("different") }] }];
    expect(runTextTrace({ instructions, inputs: [2] }).console).toEqual(["same"]);
    expect(runTextTrace({ instructions, inputs: ["2"] }).console).toEqual(["different"]);
    expect(runTextTrace({ instructions: [], inputs: [] })).toEqual({ trace: [], variables: {}, console: [], steps: 0 });
  });
  it("rejects implicit coercion, missing values, invalid conditions and unbounded work", () => {
    expect(() => runTextTrace({ instructions, inputs: [] })).toThrow("Missing input");
    expect(() => runTextTrace({ instructions: [increment], inputs: [] })).toThrow("Undefined variable");
    expect(() => runTextTrace({ instructions: [{ op: "print", value: plus(literal("2"), literal(1)) }], inputs: [] })).toThrow("no implicit conversion");
    expect(() => runTextTrace({ instructions: [{ op: "if", condition: literal(1), then: [], otherwise: [] }], inputs: [] })).toThrow("Boolean");
    expect(() => runTextTrace({ instructions: [{ op: "repeat", count: 100, body: [] }], inputs: [] }, 20)).toThrow("step limit");
    expect(() => runTextTrace({ instructions: [{ op: "print", value: plus(literal(1000000), literal(1)) }], inputs: [] })).toThrow();
  });
});

describe("pixel block events interpreter", () => {
  it("dispatches only matching hats, in declaration order, preserving shared variables", () => {
    const program = {
      hats: [
        { event: "start" as const, body: [{ op: "set" as const, name: "score", value: literal(0) }] },
        { event: "tap" as const, body: [increment] },
        { event: "tap" as const, body: [{ op: "print" as const, value: variable("score") }] },
      ],
      events: ["start" as const, "message" as const, "tap" as const, "tap" as const],
    };
    const result = runBlockEvents(program);
    expect(result.console).toEqual([1, 2]);
    expect(result.events.map(event => event.handler)).toEqual([1, 2, 3, 2, 3]);
    expect(result.variables.score).toBe(2);
    expect(runBlockEvents(program)).toEqual(result);
  });
  it("supports empty event streams and enforces a shared execution budget", () => {
    expect(runBlockEvents({ hats: [], events: [] })).toEqual({ events: [], variables: {}, console: [], steps: 0 });
    expect(runBlockEvents({ hats: [], events: ["tap"] }).events).toEqual([]);
    expect(runBlockEvents({ hats: [{ event: "tap", body: [] }], events: ["tap"] }, 2).steps).toBe(2);
    expect(() => runBlockEvents({ hats: [{ event: "tap", body: [{ op: "repeat", count: 100, body: [] }] }], events: ["tap", "tap"] }, 110)).toThrow("step limit");
    expect(() => runBlockEvents({ hats: [{ event: "tap", body: [increment] }], events: ["tap"] })).toThrow("Undefined variable");
  });
});

describe("pixel debug and test interpreter", () => {
  it("compares actual and expected output for each case and preserves regression failures", () => {
    const program = {
      instructions: [{ op: "print" as const, value: plus(input, literal(1)) }],
      cases: [{ id: "normal", inputs: [2], expected: [3] }, { id: "boundary", inputs: [0], expected: [0] }],
    };
    const result = runDebugTests(program);
    expect(result.passed).toBe(1);
    expect(result.total).toBe(2);
    expect(result.cases.map(test => [test.actual, test.passed])).toEqual([[[3], true], [[1], false]]);
    expect(result).toEqual(runDebugTests(program));
  });
  it("does not turn runtime errors into empty-output passes", () => {
    const result = runDebugTests({ instructions: [{ op: "print", value: input }], cases: [{ id: "missing", inputs: [], expected: [] }] });
    expect(result.passed).toBe(0);
    expect(result.cases[0]?.error).toBe("Missing input");
    expect(runDebugTests({ instructions: [], cases: [{ id: "empty", inputs: [], expected: [] }] }).passed).toBe(1);
  });
  it("rejects empty or duplicated test cases and reports timeout as failure", () => {
    expect(() => runDebugTests({ instructions: [], cases: [] })).toThrow();
    const test = { id: "same", inputs: [], expected: [] };
    expect(() => runDebugTests({ instructions: [], cases: [test, test] })).toThrow("distinct");
    const result = runDebugTests({ instructions: [{ op: "repeat", count: 100, body: [] }], cases: [test] }, 10);
    expect(result.cases[0]?.error).toContain("step limit");
    expect(result.passed).toBe(0);
  });
});
