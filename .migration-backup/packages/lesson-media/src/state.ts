/**
 * Server-owned playback ledger transitions (ADR 0017 Decision 10).
 *
 * Pure functions so learning-svc, the web in-process runtime and tests
 * apply identical semantics. The ledger can only move FORWARD in
 * commitment: completed/skipped are settled outcomes that a replay never
 * downgrades (watching again is an event, not a state regression) — a
 * completed or skipped intro never re-blocks a resumed lesson anywhere.
 */
import type { ExplainerPlaybackState } from "./types.js";

export interface ExplainerLedger {
  state: ExplainerPlaybackState;
  progressMs: number | null;
  completedAt: string | null;
  skippedAt: string | null;
}

export const INITIAL_EXPLAINER_LEDGER: ExplainerLedger = {
  state: "not_started",
  progressMs: null,
  completedAt: null,
  skippedAt: null,
};

export type ExplainerLedgerEvent =
  | { type: "played"; positionMs: number; at: string }
  | { type: "progress"; positionMs: number; at: string }
  | { type: "completed"; at: string }
  /**
   * C03: a skip may carry the playhead it was taken from, so an honest
   * "watched this far, then skipped" is recorded as progress and not as
   * "never reached". Progress only ever moves forward on a skip.
   */
  | { type: "skipped"; at: string; positionMs?: number }
  | { type: "replayed"; at: string };

const SETTLED: ReadonlySet<ExplainerPlaybackState> = new Set(["completed", "skipped"]);

export function applyExplainerLedgerEvent(ledger: ExplainerLedger, event: ExplainerLedgerEvent): ExplainerLedger {
  switch (event.type) {
    case "played":
    case "progress": {
      if (SETTLED.has(ledger.state)) {
        // Watching again after settling: progress may move, state may not.
        return { ...ledger, progressMs: clampMs(event.positionMs) };
      }
      return { ...ledger, state: "in_progress", progressMs: clampMs(event.positionMs) };
    }
    case "completed": {
      if (ledger.state === "completed") return ledger;
      return { ...ledger, state: "completed", completedAt: ledger.completedAt ?? event.at };
    }
    case "skipped": {
      // Completion outranks a later skip; skip after completion is a no-op.
      if (ledger.state === "completed") return ledger;
      if (ledger.state === "skipped") return ledger;
      const progressMs =
        typeof event.positionMs === "number" && event.positionMs > (ledger.progressMs ?? 0)
          ? clampMs(event.positionMs)
          : ledger.progressMs;
      return { ...ledger, state: "skipped", skippedAt: ledger.skippedAt ?? event.at, progressMs };
    }
    case "replayed":
      // Replay is engagement, never a state regression.
      return ledger;
    default:
      return ledger;
  }
}

function clampMs(ms: number): number {
  return Math.max(0, Math.min(30 * 60 * 1000, Math.round(ms)));
}

/** True when the ready-stage gate should not re-offer (design §4). */
export function explainerSettled(ledger: Pick<ExplainerLedger, "state">): boolean {
  return SETTLED.has(ledger.state);
}
