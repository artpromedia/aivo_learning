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
});
