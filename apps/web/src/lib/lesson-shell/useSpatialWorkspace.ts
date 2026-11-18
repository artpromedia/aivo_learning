"use client";
import * as React from "react";
import { appendStroke, createPlacementEffects, EMPTY_INK, eraseInk, semanticMove, sameLessonRef, type InkDraft, type StagePoint, type InputMode, type LearnerStageRenderContext, type SemanticOperation, type SpatialScene, type StageIdentity } from "@aivo/stage-runtime/learner";
import { SpatialMoveSchema, type WorkspaceDraft } from "@aivo/tutor-surface-protocol";

/** Local work is never scored. The presentation context remains the semantic draft owner. */
export function useSpatialWorkspace(context: LearnerStageRenderContext, scene: SpatialScene, makeId: () => string) {
  const snapshot = context.state.snapshot!;
  const [ink, setInk] = React.useState<InkDraft>(EMPTY_INK);
  const [mode, setMode] = React.useState<InputMode>("finger");
  const [writing, setWriting] = React.useState(false);
  const [selected, select] = React.useState<string | null>(null);
  const [status, setStatus] = React.useState("localOnly");
  const [entry, setEntry] = React.useState("");
  const [note, setNote] = React.useState("");
  const [rotation, setRotation] = React.useState(0);
  const [placement, setPlacement] = React.useState<{ id: string; object: string; target: string } | null>(null);
  const history = React.useRef<Array<{ ink: InkDraft; operations: readonly SemanticOperation[]; answerText?: string; entry: string; note: string }>>([]);
  const active = React.useRef(new Map<string, StageIdentity>());
  const pendingLocal = React.useRef<Extract<WorkspaceDraft, { kind: "spatial" }> | null>(null);
  const [, redraw] = React.useReducer((n) => n + 1, 0);
  const draft = context.state.draft?.kind === "spatial" ? context.state.draft : null;
  const operations: readonly SemanticOperation[] = pendingLocal.current?.operations ?? draft?.operations ?? [];
  const latest = React.useRef({ context, ink, operations, draft, snapshot, entry, note }); latest.current = { context, ink, operations, draft: pendingLocal.current ?? draft, snapshot, entry, note };
  const cues = React.useMemo(() => createPlacementEffects({ announce() {}, ...context.spatialEffects?.port }, context.spatialEffects?.preferences ?? { audio: false, haptics: false, quiet: true, assistive: false }), [context.spatialEffects]);
  const identity = `${snapshot.ref.sessionId}:${snapshot.ref.problemId}:${snapshot.workspace.surfaceId}:${scene.sceneId}:${scene.objects.map((o) => o.id).join()}:${scene.targets.map((t) => t.id).join()}`;
  React.useEffect(() => {
    setInk(EMPTY_INK); setEntry(draft?.answerText ?? ""); setNote(""); select(null); history.current = []; pendingLocal.current = null; active.current.clear(); setStatus("localOnly");
    return () => { for (const [id, ref] of active.current) latest.current.context.dispatch({ type: "GESTURE_SETTLED", ref, gestureId: id, outcome: "cancelled" }); active.current.clear(); };
  }, [identity]);
  React.useEffect(() => {
    if (!context.state.interruption && pendingLocal.current) {
      const restored = pendingLocal.current; pendingLocal.current = null;
      context.updateDraft(restored);
    }
  }, [context.state.interruption]);
  const remember = () => { const c = latest.current; history.current.push({ ink: c.ink, operations: c.operations, answerText: c.draft?.answerText, entry: c.entry, note: c.note }); if (history.current.length > 100) history.current.shift(); };
  const update = (ops: readonly SemanticOperation[], answerText = latest.current.draft?.answerText) => {
    const c = latest.current;
    latest.current.operations = ops;
    latest.current.draft = { kind: "spatial", surfaceId: c.snapshot.workspace.surfaceId, operations: [...ops], ...(answerText !== undefined ? { answerText } : {}) };
    if (c.context.state.interruption === "offline") { pendingLocal.current = latest.current.draft; redraw(); }
    else c.context.updateDraft({ kind: "spatial", surfaceId: c.snapshot.workspace.surfaceId, operations: [...ops], ...(answerText !== undefined ? { answerText } : {}) });
  };
  const start = (id: string) => {
    const c = latest.current; active.current.set(id, c.snapshot.ref);
    c.context.dispatch({ type: "INTERACTION_STARTED", ref: c.snapshot.ref, interactionId: id, kind: "gesture" });
  };
  const eraseStrokes = (path: readonly StagePoint[]) => {
    const c = latest.current;
    const result = eraseInk(c.ink, path);
    if (!result.erased.length) return;
    remember(); latest.current.ink = result.draft; setInk(result.draft); setStatus("localOnly");
  };
  const finishInk = (id: string, stroke: InkDraft["strokes"][number] | null) => {
    const ref = active.current.get(id); if (!ref) return; active.current.delete(id);
    const c = latest.current;
    if (stroke && sameLessonRef(ref, c.snapshot.ref)) { remember(); const result = appendStroke(c.ink, stroke); latest.current.ink = result.draft; setInk(result.draft); setStatus(result.limited ? "limited" : "localOnly"); }
    c.context.dispatch(stroke ? { type: "GESTURE_SETTLED", ref, gestureId: id, outcome: "ink", draftVersion: 1 } : { type: "GESTURE_SETTLED", ref, gestureId: id, outcome: "cancelled" });
  };
  const place = (objectId: string, targetId: string, method: "drag" | "select-place" | "keyboard" | "switch" | "accessibility", gestureId?: string) => {
    const c = latest.current; const id = gestureId ?? makeId();
    const ref = active.current.get(id) ?? c.snapshot.ref;
    if (!gestureId) start(id);
    const move = SpatialMoveSchema.parse({ operationId: id, objectId, targetId, method });
    const next = semanticMove(scene, ref, c.snapshot.ref, move, c.operations);
    if (next && next !== c.operations) { remember(); update(next); setStatus("placed"); setPlacement({ id, object: scene.objects.find((o) => o.id === objectId)!.label, target: scene.targets.find((t) => t.id === targetId)!.label }); select(null); cues(id, ""); }
    else if (!next) setStatus("invalid");
    active.current.delete(id);
    c.context.dispatch(next ? { type: "GESTURE_SETTLED", ref, gestureId: id, outcome: "moved", move } : { type: "GESTURE_SETTLED", ref, gestureId: id, outcome: "cancelled" });
    return !!next;
  };
  return {
    ink, mode, setMode, writing, setWriting, selected, select, status, setStatus, placement, entry, setEntry, note, setNote, rotation, rotate: () => setRotation((n) => (n + 90) % 360), operations, start, finishInk, eraseStrokes, place,
    cancel(id: string) { const ref = active.current.get(id); if (!ref) return; active.current.delete(id); latest.current.context.dispatch({ type: "GESTURE_SETTLED", ref, gestureId: id, outcome: "cancelled" }); },
    done() { remember(); update(operations, entry.trim()); setWriting(false); setStatus("answerReady"); },
    undo() { const previous = history.current.pop(); if (!previous) return; setInk(previous.ink); update(previous.operations, previous.answerText); setEntry(previous.entry); setNote(previous.note); setStatus("undone"); },
    clear() { remember(); latest.current.ink = EMPTY_INK; setInk(EMPTY_INK); update([], ""); setEntry(""); setNote(""); select(null); setPlacement(null); setStatus("localOnly"); },
    canUndo: history.current.length > 0,
    enabled: !context.state.pending && !context.state.outcome?.advance && (!context.state.interruption || context.state.interruption === "offline"),
  };
}
