/**
 * Autosave payload builder — incremental, idempotent, offline-safe.
 *
 * Payloads carry only the delta since the last flush (new strokes/objects +
 * removed ids) with a monotonic `seq`. The server applies payloads
 * idempotently: a replayed (sessionId, pageId, seq) is a no-op, so mobile
 * clients can retry from an offline outbox without duplicating strokes.
 */
import type {
  ScratchPadAutosavePayload,
  ScratchPadObject,
  ScratchPadStroke,
} from "./types.js";
import { normalizeStrokes, simplifyPoints, validateStrokes } from "./stroke-model.js";
import type { CanvasState } from "./canvas-reducer.js";

export const AUTOSAVE_SCHEMA_VERSION = 1 as const;
/** Hard cap on a single autosave payload after simplification (bytes). */
export const MAX_AUTOSAVE_BYTES = 512 * 1024;

export interface AutosaveCursor {
  /** Stroke ids already persisted server-side. */
  persistedStrokeIds: Set<string>;
  persistedObjectIds: Set<string>;
  /** Next sequence number to use. */
  seq: number;
}

export function initialAutosaveCursor(): AutosaveCursor {
  return { persistedStrokeIds: new Set(), persistedObjectIds: new Set(), seq: 1 };
}

export interface BuildAutosaveResult {
  payload: ScratchPadAutosavePayload | null;
  nextCursor: AutosaveCursor;
  /** True when there was nothing new to save. */
  clean: boolean;
}

export function buildAutosavePayload(input: {
  sessionId: string;
  pageId: string;
  state: CanvasState;
  cursor: AutosaveCursor;
  clientClock: string;
}): BuildAutosaveResult {
  const { state, cursor } = input;
  const newStrokes = state.strokes
    .filter((s) => !cursor.persistedStrokeIds.has(s.id))
    .map((s) => ({ ...s, points: simplifyPoints(s.points) }));
  const newObjects = state.objects.filter((o) => !cursor.persistedObjectIds.has(o.id));
  const removedStrokeIds = state.removedStrokeIds.filter((id) =>
    cursor.persistedStrokeIds.has(id),
  );
  const removedObjectIds = state.removedObjectIds.filter((id) =>
    cursor.persistedObjectIds.has(id),
  );

  if (
    newStrokes.length === 0 &&
    newObjects.length === 0 &&
    removedStrokeIds.length === 0 &&
    removedObjectIds.length === 0
  ) {
    return { payload: null, nextCursor: cursor, clean: true };
  }

  const strokeIssues = validateStrokes(newStrokes);
  if (strokeIssues.length > 0) {
    throw new Error(
      `Refusing to autosave invalid strokes: ${strokeIssues
        .slice(0, 3)
        .map((i) => i.code)
        .join(", ")}`,
    );
  }

  const payload: ScratchPadAutosavePayload = {
    sessionId: input.sessionId,
    pageId: input.pageId,
    seq: cursor.seq,
    strokes: newStrokes,
    objects: newObjects,
    removedStrokeIds,
    removedObjectIds,
    clientClock: input.clientClock,
    schemaVersion: AUTOSAVE_SCHEMA_VERSION,
  };

  const nextCursor: AutosaveCursor = {
    persistedStrokeIds: new Set(cursor.persistedStrokeIds),
    persistedObjectIds: new Set(cursor.persistedObjectIds),
    seq: cursor.seq + 1,
  };
  for (const s of newStrokes) nextCursor.persistedStrokeIds.add(s.id);
  for (const o of newObjects) nextCursor.persistedObjectIds.add(o.id);
  for (const id of removedStrokeIds) nextCursor.persistedStrokeIds.delete(id);
  for (const id of removedObjectIds) nextCursor.persistedObjectIds.delete(id);

  return { payload, nextCursor, clean: false };
}

/** Deterministic idempotency key for an autosave payload. */
export function autosaveIdempotencyKey(payload: ScratchPadAutosavePayload): string {
  return `scratch-pad:${payload.sessionId}:${payload.pageId}:${payload.seq}`;
}

export function estimatePayloadBytes(payload: ScratchPadAutosavePayload): number {
  return JSON.stringify(payload).length;
}

/**
 * G7: Canonical representation of an autosave delta (independent of clientClock
 * retry jitter) so the server can distinguish an identical retry from a
 * divergent reuse of the same `(sessionId, pageId, seq)`.
 */
export function canonicalAutosaveDelta(payload: ScratchPadAutosavePayload): string {
  const normalizedStrokes = normalizeStrokes(payload.strokes ?? []).map((s) => ({
    id: s.id,
    tool: s.tool,
    color: s.color,
    width: s.width,
    points: s.points.map((p) => ({
      x: p.x,
      y: p.y,
      t: p.t,
      pointerType: p.pointerType,
      ...(p.pressure !== undefined ? { pressure: p.pressure } : {}),
    })),
  }));
  const normalizedObjects = (payload.objects ?? []).map((o) => ({
    id: o.id,
    kind: o.kind,
    x: o.x,
    y: o.y,
    value: o.value,
    ...(o.targetId !== undefined ? { targetId: o.targetId } : {}),
  }));
  return JSON.stringify({
    sessionId: payload.sessionId,
    pageId: payload.pageId,
    seq: payload.seq,
    strokes: normalizedStrokes,
    objects: normalizedObjects,
    removedStrokeIds: [...(payload.removedStrokeIds ?? [])].sort(),
    removedObjectIds: [...(payload.removedObjectIds ?? [])].sort(),
  });
}

/**
 * Server-side merge of an autosave payload into the persisted snapshot.
 * Pure so both learning-svc and the web BFF fallback share exact semantics.
 */
export function applyAutosavePayload(
  current: { strokes: ScratchPadStroke[]; objects: ScratchPadObject[] },
  payload: ScratchPadAutosavePayload,
): { strokes: ScratchPadStroke[]; objects: ScratchPadObject[] } {
  const removedStrokes = new Set(payload.removedStrokeIds);
  const removedObjects = new Set(payload.removedObjectIds);
  const existingStrokeIds = new Set(current.strokes.map((s) => s.id));
  const existingObjectIds = new Set(current.objects.map((o) => o.id));
  const incomingStrokes = normalizeStrokes(payload.strokes ?? []);
  return {
    strokes: [
      ...current.strokes.filter((s) => !removedStrokes.has(s.id)),
      ...incomingStrokes.filter((s) => !existingStrokeIds.has(s.id) && !removedStrokes.has(s.id)),
    ],
    objects: [
      ...current.objects.filter((o) => !removedObjects.has(o.id)),
      ...payload.objects.filter((o) => !existingObjectIds.has(o.id) && !removedObjects.has(o.id)),
    ],
  };
}

