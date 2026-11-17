import { describe, expect, it, vi } from "vitest";
import { LEARNER_SPATIAL_PARITY_SCENES as scenes, learnerSpatialParitySnapshot, SpatialMoveSchema } from "@aivo/tutor-surface-protocol";
import { appendStroke, boundInk, capPoints, contentTransform, createGestureArbiter, createPlacementEffects, dragActivated, EMPTY_INK, initialLearnerStageState, inputPointer, interpretInk, normalizedPoint, reduceLearnerStage, replaySpatial, semanticMove, snapTarget, stageDraftEvidence, undoInk } from "../learner/index.js";

const scene = scenes["fraction-bar"], snapshot = learnerSpatialParitySnapshot("fraction-bar"), ref = snapshot.ref;
const move = SpatialMoveSchema.parse({ operationId: "move-1", objectId: "half", targetId: "fourths", method: "drag" });
describe("spatial parity and explicit submission", () => {
  it.each(Object.keys(scenes) as Array<keyof typeof scenes>)("replays stable home/target geometry and one operation across modalities: %s", (kind) => {
    const scene = scenes[kind], snapshot = learnerSpatialParitySnapshot(kind);
    expect(replaySpatial(scene, []).get(scene.objects[0].id)).toEqual({ ...scene.objects[0].home, targetId: null });
    const results = ["drag", "select-place", "keyboard", "switch", "accessibility"].map((method) => semanticMove(scene, snapshot.ref, snapshot.ref, SpatialMoveSchema.parse({ operationId: "one-action", objectId: scene.objects[0].id, targetId: scene.targets[0].id, method }), []));
    for (const result of results) expect(result).toEqual(results[0]);
    const target = scene.targets[0];
    expect(replaySpatial(scene, results[0]!).get(scene.objects[0].id)).toEqual({ x: target.x + target.width / 2, y: target.y + target.height / 2, targetId: target.id });
  });
  it("deduplicates twenty up deliveries but retains sequential distinct actions in one generation", () => {
    let ops = semanticMove(scene, ref, ref, move, [])!;
    for (let i = 0; i < 20; i++) ops = semanticMove(scene, ref, ref, move, ops)!;
    expect(ops).toHaveLength(1);
    expect(semanticMove(scene, ref, ref, { ...move, operationId: SpatialMoveSchema.parse({ ...move, operationId: "next-action" }).operationId }, ops)).toHaveLength(2);
    expect(semanticMove(scene, ref, { ...ref, revision: 1 }, move, [])).toBeNull();
    expect(semanticMove(scene, ref, ref, { ...move, targetId: "unknown" } as typeof move, [])).toBeNull();
  });
  it("activates at eight pixels and caps magnetic reach at half the adjacent gap with stable ties", () => {
    expect(dragActivated({ x: 0, y: 0 }, { x: 7.99, y: 0 })).toBe(false);
    expect(dragActivated({ x: 0, y: 0 }, { x: 0, y: 8 })).toBe(true);
    const bounds = { left: 0, top: 0, width: 1000, height: 800 };
    expect(snapTarget(scene, "half", { x: .895, y: .5 }, bounds)?.id).toBe("fourths");
    expect(snapTarget(scene, "half", { x: .897, y: .5 }, bounds)).toBeNull();
    const two = { ...scene, targets: [{ ...scene.targets[0], x: .1, width: .1 }, { ...scene.targets[0], id: "second" as typeof scene.targets[0]["id"], x: .22, width: .1 }] };
    expect(snapTarget(two, "half", { x: .21, y: .5 }, bounds)?.id).toBe("fourths");
    expect(snapTarget({ ...scene, targets: [{ ...scene.targets[0], targetClass: "other" }] }, "half", { x: .7, y: .5 }, bounds)).toBeNull();
  });
  it("requires explicit typed Done evidence; cannot turn ink into an answer", () => {
    const draft = { kind: "spatial" as const, surfaceId: snapshot.workspace.surfaceId, operations: semanticMove(scene, ref, ref, move, [])!.slice() };
    expect(stageDraftEvidence(snapshot.workspace, draft)).toBeNull();
    expect(stageDraftEvidence(snapshot.workspace, { ...draft, answerText: "?" })).toBeNull();
    expect(stageDraftEvidence(snapshot.workspace, { ...draft, answerText: "2" })?.kind).toBe("manipulation");
    expect(interpretInk()).toEqual({ kind: "needs_confirmation", reason: "unavailable" });
  });
  it("defers a permitted scaffold until the gesture settles and rejects incompatible IDs", () => {
    let state = reduceLearnerStage(initialLearnerStageState(), { type: "SNAPSHOT_RECEIVED", snapshot });
    const draft = { kind: "spatial" as const, surfaceId: snapshot.workspace.surfaceId, operations: semanticMove(scene, ref, ref, move, [])!.slice(), answerText: "2" };
    state = reduceLearnerStage(state, { type: "DRAFT_UPDATED", ref, draft });
    state = reduceLearnerStage(state, { type: "INTERACTION_STARTED", ref, interactionId: "ink-1", kind: "gesture" });
    const patch = { version: 1 as const, sessionId: ref.sessionId, problemId: ref.problemId, patchId: "hint-1", decisionId: "decision-1", baseRevision: 0, revision: 1, support: "hint" as const, draftPolicy: "retain" as const, prompt: snapshot.prompt };
    state = reduceLearnerStage(state, { type: "PATCH_RECEIVED", patch });
    expect(state.snapshot?.ref.revision).toBe(0);
    state = reduceLearnerStage(state, { type: "GESTURE_SETTLED", ref, gestureId: "ink-1", outcome: "ink", draftVersion: 1 });
    expect(state.snapshot?.ref.revision).toBe(1); expect(state.draft).toEqual(draft);
    const incompatible = { ...snapshot, ref: { ...ref, revision: 2 }, workspace: { ...snapshot.workspace, scene: { ...scene, targets: [{ ...scene.targets[0], targetClass: "other" }] } } };
    state = reduceLearnerStage(state, { type: "SNAPSHOT_RECEIVED", snapshot: incompatible });
    expect(state.draft).toBeNull(); expect(state.parkedDrafts).toHaveLength(1);
  });
  it("keeps ink next to the vector model across letterboxed viewports", () => {
    for (const bounds of [{ left: 0, top: 0, width: 1280, height: 800 }, { left: 30, top: 50, width: 768, height: 1024 }]) {
      const content = contentTransform(bounds);
      const point = normalizedPoint(content.left + content.width * .4, content.top + content.height * .6, content);
      expect(point.x).toBeCloseTo(.4); expect(point.y).toBeCloseTo(.6);
    }
  });
  it("emits one semantic cue and suppresses cosmetic cues for quiet/assistive profiles", () => {
    const port = { announce: vi.fn(), haptic: vi.fn(), audio: vi.fn() };
    const effects = createPlacementEffects(port, { audio: true, haptics: true, quiet: false, assistive: true });
    for (let i = 0; i < 20; i++) effects("one-action", "Placed.");
    expect(port.announce).toHaveBeenCalledTimes(1); expect(port.audio).not.toHaveBeenCalled(); expect(port.haptic).not.toHaveBeenCalled();
  });
});
describe("bounded ink and input arbitration", () => {
  it("sorts, clamps, drops nonfinite samples, retains endpoints and accepts empty strokes/taps", () => {
    const points = Array.from({ length: 900 }, (_, i) => ({ x: i / 800, y: -.1, tMs: 900 - i, pressure: 2 }));
    const capped = capPoints([...points, { x: NaN, y: 0, tMs: 0 }]);
    expect(capped).toHaveLength(512); expect(capped[0].tMs).toBe(1); expect(capped.at(-1)?.tMs).toBe(900);
    expect(capped.every((p) => p.x <= 1 && p.y === 0 && p.pressure === 1)).toBe(true);
    const empty = appendStroke(EMPTY_INK, { strokeId: "empty", pointer: "unknown", points: [] }).draft;
    const dot = appendStroke(empty, { strokeId: "dot", pointer: "touch", points: [{ x: .2, y: .3, tMs: 1 }] }).draft;
    expect(undoInk(dot)).toEqual(empty);
  });
  it("bounds a problem to 128 strokes and 256 KiB without losing retained stroke endpoints", () => {
    const points = Array.from({ length: 512 }, (_, i) => ({ x: i / 511, y: Math.sin(i) / 2 + .5, tMs: i, pressure: .5 }));
    const result = boundInk({ draftVersion: 1, strokes: Array.from({ length: 132 }, (_, i) => ({ strokeId: `s-${i}`, pointer: "pen" as const, points })) });
    expect(result.limited).toBe(true); expect(result.draft.strokes).toHaveLength(128);
    expect(new TextEncoder().encode(JSON.stringify(result.draft)).length).toBeLessThanOrEqual(262144);
    for (const stroke of result.draft.strokes) { expect(stroke.points[0]).toEqual(points[0]); expect(stroke.points.at(-1)).toEqual(points.at(-1)); }
  });
  it("uses typed ownership, rejects unknown as pen, and immediately permits explicit Finger mode", () => {
    const arbiter = createGestureArbiter(), sample = { id: 1, pointer: "pen" as const, x: 0, y: 0, tMs: 0 };
    expect(inputPointer("eraser")).toBe("unknown"); expect(inputPointer(1)).toBe("unknown");
    arbiter.setMode("pen"); expect(arbiter.begin({ ...sample, pointer: "unknown" })).toBe(false);
    expect(arbiter.begin(sample)).toBe(true); expect(arbiter.begin({ ...sample, id: 2, pointer: "touch" })).toBe(false);
    arbiter.end(1, 100); expect(arbiter.begin({ ...sample, id: 2, pointer: "touch", tMs: 399 })).toBe(false);
    arbiter.setMode("finger"); expect(arbiter.begin({ ...sample, id: 2, pointer: "touch", tMs: 101 })).toBe(true);
  });
});
