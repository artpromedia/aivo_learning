/**
 * Canvas state reducer — pure, platform-agnostic (web + mobile share it).
 *
 * Undo/redo operates over a bounded history of snapshots-of-intent (ops),
 * not bitmap states, so memory stays flat even with hundreds of strokes.
 * Clearing requires an explicit confirmation step (`clear_requested` →
 * `clear_confirmed`) so a stray tap can never destroy work.
 */
import type { ScratchPadCanvasSnapshot, ScratchPadObject, ScratchPadStroke, ScratchPadStrokeTool, ScratchPadToolId } from "./types.js";
export declare const MAX_UNDO_DEPTH = 100;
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
export type CanvasOp = {
    kind: "add_stroke";
    stroke: ScratchPadStroke;
} | {
    kind: "remove_stroke";
    stroke: ScratchPadStroke;
} | {
    kind: "add_object";
    object: ScratchPadObject;
} | {
    kind: "remove_object";
    object: ScratchPadObject;
} | {
    kind: "move_object";
    objectId: string;
    from: {
        x: number;
        y: number;
    };
    to: {
        x: number;
        y: number;
    };
} | {
    kind: "clear";
    strokes: ScratchPadStroke[];
    objects: ScratchPadObject[];
};
export type CanvasAction = {
    type: "stroke_completed";
    stroke: ScratchPadStroke;
} | {
    type: "stroke_erased";
    strokeId: string;
} | {
    type: "object_added";
    object: ScratchPadObject;
} | {
    type: "object_removed";
    objectId: string;
} | {
    type: "object_moved";
    objectId: string;
    x: number;
    y: number;
} | {
    type: "undo";
} | {
    type: "redo";
} | {
    type: "clear_requested";
} | {
    type: "clear_cancelled";
} | {
    type: "clear_confirmed";
} | {
    type: "tool_selected";
    tool: ScratchPadToolId;
} | {
    type: "color_selected";
    color: string;
} | {
    type: "width_selected";
    width: number;
} | {
    type: "restore";
    snapshot: ScratchPadCanvasSnapshot;
} | {
    type: "autosave_flushed";
};
export declare function initialCanvasState(overrides?: Partial<CanvasToolState>): CanvasState;
export declare function canvasReducer(state: CanvasState, action: CanvasAction): CanvasState;
export declare function canUndo(state: CanvasState): boolean;
export declare function canRedo(state: CanvasState): boolean;
//# sourceMappingURL=canvas-reducer.d.ts.map