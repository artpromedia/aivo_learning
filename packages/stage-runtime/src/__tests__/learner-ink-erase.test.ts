import { describe, expect, it } from "vitest";
import { eraseInk, type InkDraft } from "../learner/ink.js";

const draft: InkDraft = { draftVersion: 1, strokes: [
  { strokeId: "a", pointer: "pen", points: [{ x: 0.1, y: 0.1, tMs: 0 }, { x: 0.2, y: 0.1, tMs: 5 }] },
  { strokeId: "b", pointer: "pen", points: [{ x: 0.8, y: 0.8, tMs: 10 }] },
] };

describe("eraseInk", () => {
  it("removes only strokes the eraser path touches", () => {
    const result = eraseInk(draft, [{ x: 0.2, y: 0.11, tMs: 20 }]);
    expect(result.erased).toEqual(["a"]);
    expect(result.draft.strokes.map((s) => s.strokeId)).toEqual(["b"]);
  });
  it("returns the same draft when nothing is touched", () => {
    expect(eraseInk(draft, [{ x: 0.5, y: 0.5, tMs: 0 }]).draft).toBe(draft);
    expect(eraseInk(draft, []).draft).toBe(draft);
  });
  it("hits a stroke between its sampled points and a crossing eraser path", () => {
    const line: InkDraft = { draftVersion: 1, strokes: [{ strokeId: "line", pointer: "pen", points: [{ x: 0.1, y: 0.5, tMs: 0 }, { x: 0.2, y: 0.5, tMs: 5 }] }] };
    expect(eraseInk(line, [{ x: 0.15, y: 0.5, tMs: 9 }]).erased).toEqual(["line"]);
    expect(eraseInk(line, [{ x: 0.15, y: 0.4, tMs: 9 }, { x: 0.15, y: 0.6, tMs: 10 }]).erased).toEqual(["line"]);
    expect(eraseInk(line, [{ x: 0.15, y: 0.6, tMs: 9 }]).draft).toBe(line);
  });
});
