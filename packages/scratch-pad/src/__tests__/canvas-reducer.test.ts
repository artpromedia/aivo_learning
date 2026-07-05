import { describe, expect, it } from "vitest";
import {
  canRedo,
  canUndo,
  canvasReducer,
  initialCanvasState,
  type CanvasState,
} from "../canvas-reducer.js";
import type { ScratchPadStroke } from "../types.js";

function stroke(id: string): ScratchPadStroke {
  return {
    id,
    tool: "pencil",
    color: "#1f2937",
    width: 4,
    points: [
      { x: 0, y: 0, t: 0, pointerType: "pen" },
      { x: 10, y: 10, t: 16, pointerType: "pen" },
    ],
    createdAt: "2026-01-01T00:00:00.000Z",
  };
}

describe("canvas reducer", () => {
  it("adds strokes and tracks revision", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s2") });
    expect(state.strokes).toHaveLength(2);
    expect(state.revision).toBe(2);
  });

  it("undo/redo round-trips strokes", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    expect(canUndo(state)).toBe(true);
    state = canvasReducer(state, { type: "undo" });
    expect(state.strokes).toHaveLength(0);
    expect(canRedo(state)).toBe(true);
    state = canvasReducer(state, { type: "redo" });
    expect(state.strokes).toHaveLength(1);
    expect(state.strokes[0].id).toBe("s1");
  });

  it("undo of a persisted stroke records the removal for autosave", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    state = canvasReducer(state, { type: "undo" });
    expect(state.removedStrokeIds).toContain("s1");
  });

  it("erasing an existing stroke is undoable", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    state = canvasReducer(state, { type: "stroke_erased", strokeId: "s1" });
    expect(state.strokes).toHaveLength(0);
    state = canvasReducer(state, { type: "undo" });
    expect(state.strokes).toHaveLength(1);
  });

  it("clear requires confirmation and is undoable", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    // Confirm without request is a no-op.
    state = canvasReducer(state, { type: "clear_confirmed" });
    expect(state.strokes).toHaveLength(1);
    state = canvasReducer(state, { type: "clear_requested" });
    expect(state.clearPending).toBe(true);
    state = canvasReducer(state, { type: "clear_cancelled" });
    expect(state.clearPending).toBe(false);
    expect(state.strokes).toHaveLength(1);
    state = canvasReducer(state, { type: "clear_requested" });
    state = canvasReducer(state, { type: "clear_confirmed" });
    expect(state.strokes).toHaveLength(0);
    state = canvasReducer(state, { type: "undo" });
    expect(state.strokes).toHaveLength(1);
  });

  it("new action clears the redo stack", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    state = canvasReducer(state, { type: "undo" });
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s2") });
    expect(canRedo(state)).toBe(false);
  });

  it("objects support add/move/remove with undo", () => {
    let state: CanvasState = initialCanvasState();
    state = canvasReducer(state, {
      type: "object_added",
      object: {
        id: "o1",
        kind: "placed_label",
        x: 10,
        y: 20,
        value: "roots",
        createdAt: "2026-01-01T00:00:00.000Z",
      },
    });
    state = canvasReducer(state, { type: "object_moved", objectId: "o1", x: 50, y: 60 });
    expect(state.objects[0]).toMatchObject({ x: 50, y: 60 });
    state = canvasReducer(state, { type: "undo" });
    expect(state.objects[0]).toMatchObject({ x: 10, y: 20 });
    state = canvasReducer(state, { type: "object_removed", objectId: "o1" });
    expect(state.objects).toHaveLength(0);
    state = canvasReducer(state, { type: "undo" });
    expect(state.objects).toHaveLength(1);
  });

  it("tool selection keeps the last stroke tool for non-stroke tools", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "tool_selected", tool: "marker" });
    expect(state.tool.strokeTool).toBe("marker");
    state = canvasReducer(state, { type: "tool_selected", tool: "zoom_pan" });
    expect(state.tool.activeTool).toBe("zoom_pan");
    expect(state.tool.strokeTool).toBe("marker");
  });

  it("restore replaces content and resets history", () => {
    let state = initialCanvasState();
    state = canvasReducer(state, { type: "stroke_completed", stroke: stroke("s1") });
    state = canvasReducer(state, {
      type: "restore",
      snapshot: { strokes: [stroke("s9")], objects: [] },
    });
    expect(state.strokes.map((s) => s.id)).toEqual(["s9"]);
    expect(canUndo(state)).toBe(false);
    expect(state.removedStrokeIds).toEqual([]);
  });
});
