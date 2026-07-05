/**
 * Canvas state reducer — pure, platform-agnostic (web + mobile share it).
 *
 * Undo/redo operates over a bounded history of snapshots-of-intent (ops),
 * not bitmap states, so memory stays flat even with hundreds of strokes.
 * Clearing requires an explicit confirmation step (`clear_requested` →
 * `clear_confirmed`) so a stray tap can never destroy work.
 */
import type {
  ScratchPadCanvasSnapshot,
  ScratchPadObject,
  ScratchPadStroke,
  ScratchPadStrokeTool,
  ScratchPadToolId,
} from "./types.js";

export const MAX_UNDO_DEPTH = 100;

export interface CanvasToolState {
  activeTool: ScratchPadToolId;
  strokeTool: ScratchPadStrokeTool;
  color: string;
  width: number;
}

export interface CanvasState {
  strokes: ScratchPadStroke[];
  objects: ScratchPadObject[];
  undoStack: CanvasOp[];
  redoStack: CanvasOp[];
  tool: CanvasToolState;
  clearPending: boolean;
  /** Monotonic revision — autosave uses it to detect dirty state. */
  revision: number;
  /** Ids removed since last autosave flush (erase/undo of persisted items). */
  removedStrokeIds: string[];
  removedObjectIds: string[];
}

export type CanvasOp =
  | { kind: "add_stroke"; stroke: ScratchPadStroke }
  | { kind: "remove_stroke"; stroke: ScratchPadStroke }
  | { kind: "add_object"; object: ScratchPadObject }
  | { kind: "remove_object"; object: ScratchPadObject }
  | { kind: "move_object"; objectId: string; from: { x: number; y: number }; to: { x: number; y: number } }
  | { kind: "clear"; strokes: ScratchPadStroke[]; objects: ScratchPadObject[] };

export type CanvasAction =
  | { type: "stroke_completed"; stroke: ScratchPadStroke }
  | { type: "stroke_erased"; strokeId: string }
  | { type: "object_added"; object: ScratchPadObject }
  | { type: "object_removed"; objectId: string }
  | { type: "object_moved"; objectId: string; x: number; y: number }
  | { type: "undo" }
  | { type: "redo" }
  | { type: "clear_requested" }
  | { type: "clear_cancelled" }
  | { type: "clear_confirmed" }
  | { type: "tool_selected"; tool: ScratchPadToolId }
  | { type: "color_selected"; color: string }
  | { type: "width_selected"; width: number }
  | { type: "restore"; snapshot: ScratchPadCanvasSnapshot }
  | { type: "autosave_flushed" };

export function initialCanvasState(overrides?: Partial<CanvasToolState>): CanvasState {
  return {
    strokes: [],
    objects: [],
    undoStack: [],
    redoStack: [],
    tool: {
      activeTool: overrides?.activeTool ?? "pencil",
      strokeTool: overrides?.strokeTool ?? "pencil",
      color: overrides?.color ?? "#1f2937",
      width: overrides?.width ?? 4,
    },
    clearPending: false,
    revision: 0,
    removedStrokeIds: [],
    removedObjectIds: [],
  };
}

const STROKE_TOOLS: ScratchPadStrokeTool[] = ["pen", "pencil", "marker", "eraser", "highlighter"];

function pushUndo(stack: CanvasOp[], op: CanvasOp): CanvasOp[] {
  const next = [...stack, op];
  return next.length > MAX_UNDO_DEPTH ? next.slice(next.length - MAX_UNDO_DEPTH) : next;
}

function applyOp(state: CanvasState, op: CanvasOp, direction: "do" | "undo"): CanvasState {
  const forward = direction === "do";
  switch (op.kind) {
    case "add_stroke":
      return forward
        ? { ...state, strokes: [...state.strokes, op.stroke] }
        : {
            ...state,
            strokes: state.strokes.filter((s) => s.id !== op.stroke.id),
            removedStrokeIds: [...state.removedStrokeIds, op.stroke.id],
          };
    case "remove_stroke":
      return forward
        ? {
            ...state,
            strokes: state.strokes.filter((s) => s.id !== op.stroke.id),
            removedStrokeIds: [...state.removedStrokeIds, op.stroke.id],
          }
        : { ...state, strokes: [...state.strokes, op.stroke] };
    case "add_object":
      return forward
        ? { ...state, objects: [...state.objects, op.object] }
        : {
            ...state,
            objects: state.objects.filter((o) => o.id !== op.object.id),
            removedObjectIds: [...state.removedObjectIds, op.object.id],
          };
    case "remove_object":
      return forward
        ? {
            ...state,
            objects: state.objects.filter((o) => o.id !== op.object.id),
            removedObjectIds: [...state.removedObjectIds, op.object.id],
          }
        : { ...state, objects: [...state.objects, op.object] };
    case "move_object": {
      const target = forward ? op.to : op.from;
      return {
        ...state,
        objects: state.objects.map((o) =>
          o.id === op.objectId ? { ...o, x: target.x, y: target.y } : o,
        ),
      };
    }
    case "clear":
      return forward
        ? {
            ...state,
            strokes: [],
            objects: [],
            removedStrokeIds: [...state.removedStrokeIds, ...op.strokes.map((s) => s.id)],
            removedObjectIds: [...state.removedObjectIds, ...op.objects.map((o) => o.id)],
          }
        : { ...state, strokes: [...op.strokes], objects: [...op.objects] };
  }
}

export function canvasReducer(state: CanvasState, action: CanvasAction): CanvasState {
  switch (action.type) {
    case "stroke_completed": {
      const op: CanvasOp = { kind: "add_stroke", stroke: action.stroke };
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: [],
        revision: state.revision + 1,
      };
    }
    case "stroke_erased": {
      const stroke = state.strokes.find((s) => s.id === action.strokeId);
      if (!stroke) return state;
      const op: CanvasOp = { kind: "remove_stroke", stroke };
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: [],
        revision: state.revision + 1,
      };
    }
    case "object_added": {
      const op: CanvasOp = { kind: "add_object", object: action.object };
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: [],
        revision: state.revision + 1,
      };
    }
    case "object_removed": {
      const object = state.objects.find((o) => o.id === action.objectId);
      if (!object) return state;
      const op: CanvasOp = { kind: "remove_object", object };
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: [],
        revision: state.revision + 1,
      };
    }
    case "object_moved": {
      const object = state.objects.find((o) => o.id === action.objectId);
      if (!object) return state;
      const op: CanvasOp = {
        kind: "move_object",
        objectId: action.objectId,
        from: { x: object.x, y: object.y },
        to: { x: action.x, y: action.y },
      };
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: [],
        revision: state.revision + 1,
      };
    }
    case "undo": {
      const op = state.undoStack[state.undoStack.length - 1];
      if (!op) return state;
      return {
        ...applyOp(state, op, "undo"),
        undoStack: state.undoStack.slice(0, -1),
        redoStack: [...state.redoStack, op],
        revision: state.revision + 1,
      };
    }
    case "redo": {
      const op = state.redoStack[state.redoStack.length - 1];
      if (!op) return state;
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: state.redoStack.slice(0, -1),
        revision: state.revision + 1,
      };
    }
    case "clear_requested":
      if (state.strokes.length === 0 && state.objects.length === 0) return state;
      return { ...state, clearPending: true };
    case "clear_cancelled":
      return { ...state, clearPending: false };
    case "clear_confirmed": {
      if (!state.clearPending) return state;
      const op: CanvasOp = { kind: "clear", strokes: state.strokes, objects: state.objects };
      return {
        ...applyOp(state, op, "do"),
        undoStack: pushUndo(state.undoStack, op),
        redoStack: [],
        clearPending: false,
        revision: state.revision + 1,
      };
    }
    case "tool_selected": {
      const strokeTool = STROKE_TOOLS.includes(action.tool as ScratchPadStrokeTool)
        ? (action.tool as ScratchPadStrokeTool)
        : state.tool.strokeTool;
      return { ...state, tool: { ...state.tool, activeTool: action.tool, strokeTool } };
    }
    case "color_selected":
      return { ...state, tool: { ...state.tool, color: action.color } };
    case "width_selected":
      return { ...state, tool: { ...state.tool, width: action.width } };
    case "restore":
      return {
        ...state,
        strokes: [...action.snapshot.strokes],
        objects: [...action.snapshot.objects],
        undoStack: [],
        redoStack: [],
        clearPending: false,
        removedStrokeIds: [],
        removedObjectIds: [],
      };
    case "autosave_flushed":
      return { ...state, removedStrokeIds: [], removedObjectIds: [] };
    default:
      return state;
  }
}

export function canUndo(state: CanvasState): boolean {
  return state.undoStack.length > 0;
}

export function canRedo(state: CanvasState): boolean {
  return state.redoStack.length > 0;
}
