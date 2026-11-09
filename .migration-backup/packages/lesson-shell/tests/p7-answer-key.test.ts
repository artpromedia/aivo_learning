import { describe, expect, it } from "vitest";
import { sceneSpecSchema } from "@aivo/content-pack/scene-spec";
import { evaluateSceneAnswer } from "@aivo/content-pack/scene-answer";
import { correctSceneResponse } from "../src/answer-key.js";

const base = { sceneId: "p7-key-test", tutor: "pixel", band: "6-8", theme: "pixel-world", skill: "csta.2-ap-13", primitive: "manipulate", prompt: "Try", scaffolds: [] };
const flow = { kind: "flow", layout: "network", task: "path", nodes: ["a", "b", "c", "d"].map(id => ({ id, label: id })), edges: [{ from: "a", to: "c", directed: true }, { from: "a", to: "b", directed: true }, { from: "b", to: "c", directed: true }, { from: "c", to: "b", directed: true }, { from: "b", to: "d", directed: true }, { from: "c", to: "d", directed: true }] };
describe("P7 correct scene responses", () => {
  it("uses first accepted values and returns independent program solutions", () => {
    const assign = sceneSpecSchema.parse({ ...base, bandActivity: { kind: "classify", items: [{ id: "x", label: "X" }, { id: "y", label: "Y" }], bins: [{ id: "a", label: "A" }, { id: "b", label: "B" }] }, answer: { kind: "assign", accepted: { x: ["b", "a"], y: ["a"] } } });
    expect(correctSceneResponse(assign)).toEqual({ assigned: { x: "b", y: "a" } });
    const program = sceneSpecSchema.parse({ ...base, bandActivity: { kind: "program", editor: "text", palette: ["say"], maxSteps: 20, tests: [{ id: "t", inputs: {}, expectSay: [2] }] }, answer: { kind: "program", solution: [{ op: "say", value: 2 }] } });
    const got = correctSceneResponse(program);
    expect(evaluateSceneAnswer(program, got)).toBe("correct");
    expect(got.program).not.toBe(program.answer.kind === "program" ? program.answer.solution : undefined);
  });
  it("finds deterministic shortest routes visiting required nodes in listed order", () => {
    const s = sceneSpecSchema.parse({ ...base, bandActivity: flow, answer: { kind: "path", from: "a", to: "d", mustVisit: ["b", "c"], maxSteps: 3 } });
    expect(correctSceneResponse(s)).toEqual({ path: ["a", "b", "c", "d"] });
    expect(evaluateSceneAnswer(s, correctSceneResponse(s))).toBe("correct");
    const simple = sceneSpecSchema.parse({ ...base, bandActivity: flow, answer: { kind: "path", from: "a", to: "d" } });
    expect(correctSceneResponse(simple)).toEqual({ path: ["a", "c", "d"] });
    const empty = sceneSpecSchema.parse({ ...base, bandActivity: flow, answer: { kind: "path", from: "a", to: "a", mustVisit: ["a"], maxSteps: 0 } });
    expect(correctSceneResponse(empty)).toEqual({ path: ["a"] });
  });
  it("throws when directed edges or maxSteps make the required route impossible", () => {
    for (const answer of [{ kind: "path", from: "a", to: "d", mustVisit: ["b", "c"], maxSteps: 2 }, { kind: "path", from: "d", to: "a" }]) {
      const s = sceneSpecSchema.parse({ ...base, bandActivity: flow, answer });
      expect(() => correctSceneResponse(s)).toThrow("no valid route");
    }
  });
  it("traverses undirected edges backwards and revisits nodes to satisfy ordered waypoints", () => {
    const undirected = sceneSpecSchema.parse({ ...base, bandActivity: { ...flow, edges: [{ from: "b", to: "a" }, { from: "b", to: "c" }, { from: "c", to: "d" }] }, answer: { kind: "path", from: "a", to: "d", mustVisit: ["c", "b"], maxSteps: 5 } });
    expect(correctSceneResponse(undirected)).toEqual({ path: ["a", "b", "c", "b", "c", "d"] });
    expect(evaluateSceneAnswer(undirected, correctSceneResponse(undirected))).toBe("correct");
  });
});
