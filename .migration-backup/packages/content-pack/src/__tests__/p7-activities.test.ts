import { describe, expect, it } from "vitest";
import { algorithmTrace, assignCorrect, describeAlgoFrame, describeMap, isValidFlowPath, parsePixelText, pixelProgramSchema, printPixelText, runPixelProgram, type P7Activity, type PixelProgram, type ProgramActivity } from "../p7-activities.js";
import { sceneBandActivitySchema, sceneSpecSchema } from "../scene-spec.js";
import { evaluateSceneAnswer } from "../scene-answer.js";
import { projectSceneForClient, sceneKeyPaths } from "../scene-client.js";

const program: ProgramActivity = { kind: "program", editor: "text", palette: ["move", "say"], maxSteps: 200, world: { grid: { w: 3, h: 3, start: [0, 0], goal: [2, 0] }, facing: "e" } };
const flow: Extract<P7Activity, { kind: "flow" }> = { kind: "flow", layout: "chain", nodes: [{ id: "a", label: "A" }, { id: "b", label: "B" }, { id: "c", label: "C" }], edges: [{ from: "a", to: "b", directed: true }, { from: "b", to: "c" }], task: "path" };
const classify = { kind: "classify", items: [{ id: "x", label: "X" }, { id: "y", label: "Y" }], bins: [{ id: "a", label: "A" }, { id: "b", label: "B" }] };
const map = { kind: "mapgrid", cols: 3, rows: 3, cells: Array(9).fill("water"), legend: true, compass: true, questions: [{ id: "q", prompt: "Where?", type: "pickCell" }] };
const base = { sceneId: "p7-test", tutor: "nova", band: "k5", theme: "space", skill: "K.OA.A.2", primitive: "manipulate", prompt: "Try", scaffolds: [] };
function scene(activity: unknown, answer: unknown) { return sceneSpecSchema.parse({ ...base, bandActivity: activity, answer }); }
function parse(src: string): PixelProgram { const p = parsePixelText(src); if (!p.ok) throw new Error(JSON.stringify(p)); return p.program; }

describe("P7 schemas", () => {
  const activities = [
    { kind: "timeline", mode: "sequence", events: [{ id: "x", label: "X" }, { id: "y", label: "Y" }], slots: [{ id: "a", label: "A" }, { id: "b", label: "B" }] },
    { kind: "casefile", cards: [{ id: "c", kind: "source", title: "Title", body: "Body", sourceDate: "2000" }], questions: [{ id: "q", prompt: "Who?", type: "choice", options: ["A", "B"] }] },
    classify, map,
    { kind: "datachart", chart: "line", xLabel: "X", yLabel: "Y", series: [{ id: "s", label: "S", pattern: "dots", points: [1, 2] }], categories: ["A", "B"], questions: [{ id: "q", prompt: "How many?", type: "number" }] },
    flow, program,
    { kind: "algoviz", algorithm: "bubble", values: [3, 1, 2], questions: [{ id: "q", at: 0, prompt: "Next?", type: "pickPair" }] },
  ];
  it.each(activities)("accepts bounded $kind stimulus and rejects keys", a => {
    expect(scene(a, { kind: "none" }).bandActivity?.kind).toBe(a.kind);
    expect(sceneBandActivitySchema.safeParse({ ...a, accepted: {} }).success).toBe(false);
    expect(sceneBandActivitySchema.safeParse({ ...a, hiddenTests: [] }).success).toBe(false);
    expect(sceneBandActivitySchema.safeParse({ ...a, solution: [] }).success).toBe(false);
  });
  it("rejects invalid cross references, disclosure, geometry and lengths", () => {
    const bad = [
      { ...activities[1], cards: [{ id: "c", kind: "source", title: "Title", body: "Body" }] },
      { ...map, cells: ["water"] }, { ...map, layers: [{ id: "l", label: "L", pattern: "dots", values: [1] }] },
      { ...map, axes: { lat: [0, 1, 2], lon: [0, 1] } },
      { ...activities[4], series: [{ id: "s", label: "S", pattern: "dots", points: [1, 2, 3] }] },
      { ...flow, edges: [{ from: "a", to: "missing" }] },
      { ...program, world: { grid: { w: 3, h: 3, start: [4, 0], goal: [0, 0] } } },
      { ...activities[7], algorithm: "binary", target: 2 },
      { ...activities[7], questions: [{ id: "q", at: 500, prompt: "Q", type: "number" }] },
    ];
    for (const a of bad) expect(sceneSpecSchema.safeParse({ ...base, bandActivity: a, answer: { kind: "none" } }).success).toBe(false);
    for (const [a, answer] of [[classify, { kind: "assign", accepted: { missing: [1] } }], [classify, { kind: "path", from: "a", to: "b" }], [flow, { kind: "path", from: "a", to: "missing" }], [flow, { kind: "program" }]]) expect(() => scene(a, answer)).toThrow();
    expect(pixelProgramSchema.safeParse([{ op: "eval", value: "bad" }]).success).toBe(false);
  });
});

describe("P7 answer rules and projection", () => {
  it("assign accepts several right values, requires all keys, ignores extra keys, compares types", () => {
    const accepted = { x: ["a", "b"], y: [1, 2] }, s = scene(classify, { kind: "assign", accepted });
    for (const assigned of [{ x: "a", y: 1 }, { x: "b", y: 2, extra: "ignored" }]) expect(evaluateSceneAnswer(s, { assigned })).toBe("correct");
    for (const assigned of [undefined, {}, { x: "a" }, { x: "a", y: "1" }, { x: "wrong", y: 1 }]) expect(evaluateSceneAnswer(s, { assigned })).toBe("incorrect");
    expect(assignCorrect({}, {})).toBe(false);
  });
  it("checks directed paths, maxSteps, mustVisit, endpoints and unknown nodes", () => {
    const rule = { kind: "path", from: "a", to: "c", maxSteps: 2, mustVisit: ["b"] } as const;
    const s = scene(flow, rule);
    expect(evaluateSceneAnswer(s, { path: ["a", "b", "c"] })).toBe("correct");
    expect(isValidFlowPath(flow, { from: "a", to: "c", mustVisit: ["c", "b"] }, ["a", "b", "c"])).toBe(false);
    expect(isValidFlowPath(flow, { from: "a", to: "c", mustVisit: ["c", "b"] }, ["a", "b", "c", "b", "c"])).toBe(true);
    for (const path of [undefined, [], ["a", "c"], ["a", "b", "unknown", "c"], ["a", "b", "c", "b", "c"], ["b", "c"]]) expect(evaluateSceneAnswer(s, { path })).toBe("incorrect");
    expect(isValidFlowPath(flow, { from: "c", to: "b" }, ["c", "b"])).toBe(true);
    expect(isValidFlowPath(flow, { from: "b", to: "a" }, ["b", "a"])).toBe(false);
    expect(isValidFlowPath(flow, { from: "a", to: "b", mustVisit: ["c"] }, ["a", "b"])).toBe(false);
  });
  it("reruns AST/text against all visible/hidden tests and world goal", () => {
    const a = { ...program, tests: [{ id: "v", inputs: { x: 2 }, expectSay: [2] }] };
    const src = "repeat 2\nmove\nend\nsay x";
    const s = scene(a, { kind: "program", solution: parse(src), hiddenTests: [{ id: "h", inputs: { x: 3 }, expectSay: [3] }] });
    for (const p of [src, parse(src)]) expect(evaluateSceneAnswer(s, { program: p })).toBe("correct");
    for (const p of [undefined, "", "move", "repeat 2\nmove\nend\nsay 2", "say missing", "invalid"]) expect(evaluateSceneAnswer(s, { program: p })).toBe("incorrect");
    const noWorld = scene({ ...program, world: undefined, tests: [{ id: "v", inputs: {}, expectSay: [4] }] }, { kind: "program", solution: parse("say 4") });
    expect(evaluateSceneAnswer(noWorld, { program: "say 4" })).toBe("correct");
    expect(evaluateSceneAnswer(noWorld, { program: "say 4\nsay 5" })).toBe("incorrect");
  });
  it("strips every new answer key and preserves stimulus without hidden keys", () => {
    for (const s of [scene(classify, { kind: "assign", accepted: { x: ["a"] } }), scene(flow, { kind: "path", from: "a", to: "c", mustVisit: ["b"], maxSteps: 2 }), scene(program, { kind: "program", solution: parse("move\nmove"), hiddenTests: [{ id: "h", inputs: {} }] })]) {
      const c = projectSceneForClient(s);
      expect(c.answer).toEqual({ kind: s.answer.kind }); expect(c.bandActivity).toEqual(s.bandActivity); expect(sceneKeyPaths(c)).toEqual([]);
    }
  });
  it("requires a self-checking authored program solution", () => {
    for (const solution of [undefined, [], parse("move"), parse("say missing"), parse("while 1\nend")]) expect(() => scene(program, { kind: "program", solution })).toThrow();
    const a = { ...program, world: undefined, tests: [{ id: "v", inputs: { x: 1 }, expectSay: [1] }] };
    expect(() => scene(a, { kind: "program", solution: parse("say 1"), hiddenTests: [{ id: "h", inputs: { x: 2 }, expectSay: [2] }] })).toThrow();
    expect(() => scene(a, { kind: "program", solution: parse("say x"), hiddenTests: [{ id: "h", inputs: { x: 2 }, expectSay: [2] }] })).not.toThrow();
  });
});

describe("Pixel interpreter and text parser", () => {
  it("supports loops, if/else, while, variables, precedence, say and start events", () => {
    const src = "on start\nset x = 1 + 2 * 3\nrepeat 2\nchange x by -1\nend\nwhile not at goal\nif wall ahead\nturn right\nelse\nmove\nend\nend\nsay x\nsay (x + 1) / 2\nend\non tap\nsay 99\nend";
    const ast = parse(src), result = runPixelProgram(program, ast);
    expect(result.error).toBeUndefined(); expect(result.reachedGoal).toBe(true); expect(result.said).toEqual([5, 3]); expect(result.path).toEqual([[0, 0], [1, 0], [2, 0]]);
    expect(parsePixelText(printPixelText(ast))).toEqual({ ok: true, program: ast });
    expect(runPixelProgram(program, ast)).toEqual(result);
    expect(runPixelProgram(program, parse("if 1\nsay 2\nelse\nsay 3\nend" )).said).toEqual([2]);
  });
  it("walls stop movement and conditionals sense them", () => {
    const a = { ...program, world: { ...program.world!, walls: [[1, 0] as [number, number]] } };
    const r = runPixelProgram(a, parse("move\nif wall ahead\nsay 1\nend")); expect(r.path).toEqual([[0, 0]]); expect(r.said).toEqual([1]); expect(r.reachedGoal).toBe(false);
  });
  it("bounds execution including empty loops and rejects unknown vars/div-zero", () => {
    for (const src of ["while 1\nend", "repeat 999999\nend"]) expect(runPixelProgram(program, parse(src)).error?.code).toBe("step-limit");
    expect(runPixelProgram(program, parse("say x")).error?.code).toBe("unknown-var");
    expect(runPixelProgram(program, parse("say 1 / 0")).error?.code).toBe("div-zero");
    expect(runPixelProgram(program, parse("say 1 % 0")).error?.code).toBe("div-zero");
    expect(runPixelProgram(program, parse("say 0 and missing\nsay 1 or missing")).said).toEqual([0, 1]);
    expect(runPixelProgram(program, []).error).toBeUndefined();
    expect(runPixelProgram(program, [{ op: "bad" }] as unknown as PixelProgram).error?.code).toBe("parse");
  });
  it("reports parse errors with line and never executes arbitrary text", () => {
    for (const src of ["move\nnope", "move\nsay @", "move\nelse", "move\nsay (2", "move\nset x =", "move\nsay globalThis()", "move\nrepeat 2"]) {
      const p = parsePixelText(src); expect(p.ok).toBe(false); if (!p.ok) { expect(p.error.code).toBe("parse"); expect(p.error.line).toBeGreaterThanOrEqual(2); }
    }
    expect(parsePixelText("")).toEqual({ ok: true, program: [] });
  });
});

describe("algorithm traces and structured descriptions", () => {
  it.each(["bubble", "selection", "insertion"] as const)("sorts %s deterministically without mutation", algorithm => {
    const a = { algorithm, values: [3, 1, 2] }; const trace = algorithmTrace(a);
    expect(trace.at(-1)?.array).toEqual([1, 2, 3]); expect(a.values).toEqual([3, 1, 2]); expect(trace.some(f => f.compare)).toBe(true); expect(trace.some(f => f.swap)).toBe(true); expect(algorithmTrace(a)).toEqual(trace);
    expect(describeAlgoFrame(trace[1])).toEqual(trace[1]);
  });
  it("finds linear/binary targets and represents misses with no found frame", () => {
    for (const algorithm of ["linear", "binary"] as const) {
      expect(algorithmTrace({ algorithm, values: [1, 2, 3], target: 2 }).at(-1)?.found).toBe(1);
      expect(algorithmTrace({ algorithm, values: [1, 2, 3], target: 9 }).some(f => f.found !== undefined)).toBe(false);
      expect(algorithmTrace({ algorithm, values: [], target: 2 })).toEqual([{ array: [] }]);
    }
  });
  it("describes map cells as data, not generated language", () => {
    const a = sceneBandActivitySchema.parse({ ...map, markers: [{ id: "m", cell: 4, glyph: "S", label: "School" }], layers: [{ id: "p", label: "Population", pattern: "dots", values: Array(9).fill(40) }] });
    if (a.kind !== "mapgrid") throw new Error("map");
    expect(describeMap(a, 4, ["p"])).toEqual({ row: 1, col: 1, terrain: "water", labels: [], markers: a.markers, layers: [{ id: "p", label: "Population", value: 40 }] });
    expect(describeMap(a, 0).layers).toEqual([]);
  });
});
