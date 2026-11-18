/**
 * Autosave payload builder — incremental, idempotent, offline-safe.
 *
 * Payloads carry only the delta since the last flush (new strokes/objects +
 * removed ids) with a monotonic `seq`. The server applies payloads
 * idempotently: a replayed (sessionId, pageId, seq) is a no-op, so mobile
 * clients can retry from an offline outbox without duplicating strokes.
 */
import type { ScratchPadAutosavePayload, ScratchPadObject, ScratchPadStroke } from "./types.js";
import type { CanvasState } from "./canvas-reducer.js";
export declare const AUTOSAVE_SCHEMA_VERSION: 1;
/** Hard cap on a single autosave payload after simplification (bytes). */
export declare const MAX_AUTOSAVE_BYTES: number;
export interface AutosaveCursor {
    /** Stroke ids already persisted server-side. */
    persistedStrokeIds: Set<string>;
    persistedObjectIds: Set<string>;
    /** Next sequence number to use. */
    seq: number;
}
export declare function initialAutosaveCursor(): AutosaveCursor;
export interface BuildAutosaveResult {
    payload: ScratchPadAutosavePayload | null;
    nextCursor: AutosaveCursor;
    /** True when there was nothing new to save. */
    clean: boolean;
}
export declare function buildAutosavePayload(input: {
    sessionId: string;
    pageId: string;
    state: CanvasState;
    cursor: AutosaveCursor;
    clientClock: string;
}): BuildAutosaveResult;
/** Deterministic idempotency key for an autosave payload. */
export declare function autosaveIdempotencyKey(payload: ScratchPadAutosavePayload): string;
export declare function estimatePayloadBytes(payload: ScratchPadAutosavePayload): number;
/**
 * G7: Canonical representation of an autosave delta (independent of clientClock
 * retry jitter) so the server can distinguish an identical retry from a
 * divergent reuse of the same `(sessionId, pageId, seq)`.
 */
export declare function canonicalAutosaveDelta(payload: ScratchPadAutosavePayload): string;
/**
 * Server-side merge of an autosave payload into the persisted snapshot.
 * Pure so both learning-svc and the web BFF fallback share exact semantics.
 */
export declare function applyAutosavePayload(current: {
    strokes: ScratchPadStroke[];
    objects: ScratchPadObject[];
}, payload: ScratchPadAutosavePayload): {
    strokes: ScratchPadStroke[];
    objects: ScratchPadObject[];
};
//# sourceMappingURL=autosave.d.ts.map