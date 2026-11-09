/**
 * Adult-visibility rollup (design §23; ADR 0017).
 *
 * Adults see the explainer as CONTEXT, never a score: one quiet row derived
 * from the session's playback ledger. Hard rules, enforced here by
 * construction:
 *  - skipping is never framed as noncompliance (the outcome word is
 *    "skipped", the tooltip copy lives with the adult surface);
 *  - no seek-level or per-scene analytics — only the settled outcome, an
 *    approximate percent for partial views, and the supports used;
 *  - no mastery linkage (these fields ride the SessionSummary payload but
 *    never feed any score);
 *  - no provider/model names, no learner identity beyond what the summary
 *    already carries.
 */
import type { ExplainerFallbackKind, ExplainerPlaybackState } from "./types.js";

export const EXPLAINER_ADULT_OUTCOMES = [
  "watched",
  "partial",
  "skipped",
  "fallback",
  "unavailable",
] as const;
export type ExplainerAdultOutcome = (typeof EXPLAINER_ADULT_OUTCOMES)[number];

export interface ExplainerAdultRollupInput {
  /** The session's playback ledger (server state). */
  playbackState: ExplainerPlaybackState;
  progressMs: number | null;
  /** Asset duration; null when the asset is gone/retired. */
  durationMs: number | null;
  /** Typed fallback rung actually served, when not the storyboard. */
  fallbackUsed: string | null;
  /** True when the assigned asset can no longer play (retired/invalid). */
  assetUnavailable?: boolean;
  /** From the completion event payload, when one was accepted. */
  completionStats?: { speedUsed?: number; captionsOn?: boolean } | null;
}

export interface ExplainerAdultRollup {
  explainerOffered: boolean;
  /** Absent when offered but never engaged (nothing to report). */
  explainerOutcome?: ExplainerAdultOutcome;
  /** Learner-safe support strings ("Captions on", "Read it instead"). */
  explainerSupports: string[];
}

const FALLBACK_SUPPORT_COPY: Record<string, string> = {
  transcript: "Read the preview instead",
  audio_only: "Listened to the preview",
  key_ideas: "Saw the key ideas instead",
  storyboard: "Watched the preview",
  start_lesson: "Went straight to the lesson",
};

/**
 * Pure rollup from the ledger. Percent is bucketed to 10s (never a precise
 * trace); supports carry captions/speed only when a completion event
 * recorded them.
 */
export function buildExplainerAdultRollup(input: ExplainerAdultRollupInput): ExplainerAdultRollup {
  const supports: string[] = [];
  const stats = input.completionStats ?? null;
  if (stats?.captionsOn === true) supports.push("Captions on");
  if (typeof stats?.speedUsed === "number" && stats.speedUsed !== 1) {
    supports.push(`Watched at ${stats.speedUsed}× speed`);
  }
  if (input.fallbackUsed && FALLBACK_SUPPORT_COPY[input.fallbackUsed]) {
    supports.push(FALLBACK_SUPPORT_COPY[input.fallbackUsed]);
  }

  if (input.assetUnavailable) {
    return { explainerOffered: true, explainerOutcome: "unavailable", explainerSupports: supports };
  }
  if (input.fallbackUsed && input.fallbackUsed !== "storyboard") {
    return { explainerOffered: true, explainerOutcome: "fallback", explainerSupports: supports };
  }
  switch (input.playbackState) {
    case "completed":
      return { explainerOffered: true, explainerOutcome: "watched", explainerSupports: supports };
    case "skipped":
      return { explainerOffered: true, explainerOutcome: "skipped", explainerSupports: supports };
    case "in_progress": {
      if (input.progressMs != null && input.durationMs != null && input.durationMs > 0) {
        const pct = Math.min(90, Math.round(((input.progressMs / input.durationMs) * 100) / 10) * 10);
        if (pct > 0) supports.push(`Watched about ${pct}%`);
      }
      return { explainerOffered: true, explainerOutcome: "partial", explainerSupports: supports };
    }
    default:
      // Offered but never engaged: nothing to report beyond the offer —
      // absence of an outcome is honest, not a gap.
      return { explainerOffered: true, explainerSupports: supports };
  }
}

/** The typed fallback kinds adults may see named (guards free-text drift). */
export function isKnownFallbackKind(kind: string): kind is ExplainerFallbackKind {
  return kind in FALLBACK_SUPPORT_COPY;
}
