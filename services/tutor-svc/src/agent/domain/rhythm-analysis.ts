/**
 * All-Tutors Agentic Program — analyze_rhythm_pattern (tutor: cadence, music).
 *
 * Pure deterministic timing math over TYPED tap/pad event times from the
 * lesson surface. No audio is ever recorded or analyzed — the required
 * `note` field in every successful payload states this so the model can
 * never present the result as listening. No network, no clock, no
 * randomness: identical taps always yield the identical analysis.
 *
 * Frame of reference the code can't show: `onsets_ms` are measured from
 * pattern start (beat 0 = 0 ms), the same clock the lesson surface starts
 * when the pattern begins. The grid is NOT re-anchored to the first tap —
 * re-anchoring would zero out systematic latency and make the
 * rushing/dragging tendency undetectable.
 *
 * Deliberate simplifications (the schema admits them to the model):
 *   - Matching is greedy per played onset in time order (nearest unmatched
 *     expected onset within tolerance, earlier expected wins exact ties),
 *     not a globally optimal assignment. For learner tapping at these
 *     tolerances the two agree in practice.
 *   - Steadiness is the spread of consecutive PLAYED intervals, so it is
 *     only meaningful for evenly-spaced patterns; a mixed-note-value
 *     pattern (e.g. [0, 0.5, 1, 2]) shows interval spread by design.
 */
import type { DomainToolContext } from "../tools.js";

export const ANALYZE_RHYTHM_PATTERN_SCHEMA: {
  description: string;
  parameters: Record<string, unknown>;
} = {
  description:
    "Deterministic timing analysis of the learner's TYPED tap/pad events against an expected beat " +
    "grid: matched/missed/extra counts, timing error in ms, rushing/dragging tendency, and interval " +
    "steadiness. Tap times are measured from pattern start (beat 0 = 0 ms). No audio is recorded or " +
    "analyzed and no pitch is assessed — this reads event timestamps only. Matching is greedy " +
    "nearest-beat within a tolerance of 25% of the beat interval.",
  parameters: {
    type: "object",
    properties: {
      onsets_ms: {
        type: "array",
        items: { type: "number", minimum: 0 },
        maxItems: 256,
        description:
          "Tap/pad event times in ms from pattern start, as reported by the rhythm surface. Order does not matter.",
      },
      tempo_bpm: {
        type: "number",
        minimum: 30,
        maximum: 300,
        description: "Tempo of the pattern the learner played along to.",
      },
      beats_per_bar: {
        type: "integer",
        minimum: 2,
        maximum: 12,
        description:
          "Meter context (default 4). Validated only — the timing math is meter-independent.",
      },
      pattern_beats: {
        type: "array",
        items: { type: "number", minimum: 0 },
        maxItems: 256,
        description:
          "Expected onset positions in beats from pattern start, e.g. [0,1,2,3] or [0,0.5,1]. " +
          "Default: every whole beat across the span of the taps.",
      },
    },
    required: ["onsets_ms", "tempo_bpm"],
    additionalProperties: false,
  },
};

const MAX_ONSETS = 256;
// Default grid guard: 256 taps over a normal exercise never approach this;
// only a wild outlier timestamp can, and that deserves a refusal, not a
// multi-thousand-entry grid.
const MAX_GRID_ONSETS = 512;

// Signed-error thresholds (ms) for calling a tendency: inside ±15ms mean
// error a human tapper is effectively on the beat.
const TENDENCY_THRESHOLD_MS = 15;

// Steadiness bands are tempo-relative so 30 and 300 bpm judge alike:
// spread under 5% of a beat is metronome-tight; past 15% the pulse wanders.
const STEADY_TIGHT_RATIO = 0.05;
const STEADY_MODERATE_RATIO = 0.15;

const round1 = (n: number): number => Math.round(n * 10) / 10;

/** null when any entry is not a finite non-negative number. */
function asFiniteNonNegative(arr: unknown[]): number[] | null {
  const out: number[] = [];
  for (const v of arr) {
    if (typeof v !== "number" || !Number.isFinite(v) || v < 0) return null;
    out.push(v);
  }
  return out;
}

export function analyzeRhythmPattern(
  args: Record<string, unknown>,
  _ctx: DomainToolContext,
): Record<string, unknown> {
  if (!Array.isArray(args.onsets_ms)) {
    return { error: "onsets_ms must be an array of tap times in ms from the rhythm surface" };
  }
  if (args.onsets_ms.length === 0) {
    return {
      error:
        "onsets_ms is empty — no taps to analyze; have the learner play the pattern on the rhythm surface first",
    };
  }
  if (args.onsets_ms.length > MAX_ONSETS) {
    return {
      error: `too many onsets (${args.onsets_ms.length}) — the analyzer accepts at most ${MAX_ONSETS} taps`,
    };
  }
  const rawOnsets = asFiniteNonNegative(args.onsets_ms);
  if (rawOnsets === null) {
    return { error: "onsets_ms must contain only finite, non-negative numbers (milliseconds)" };
  }

  const tempo = args.tempo_bpm;
  if (typeof tempo !== "number" || !Number.isFinite(tempo) || tempo < 30 || tempo > 300) {
    return { error: "tempo_bpm must be a number between 30 and 300" };
  }

  const bpb = args.beats_per_bar;
  if (
    bpb !== undefined &&
    (typeof bpb !== "number" || !Number.isInteger(bpb) || bpb < 2 || bpb > 12)
  ) {
    return { error: "beats_per_bar must be an integer between 2 and 12" };
  }

  const interBeatMs = 60_000 / tempo;
  const toleranceMs = interBeatMs * 0.25;
  const onsets = [...rawOnsets].sort((a, b) => a - b);

  let expectedMs: number[];
  if (args.pattern_beats !== undefined) {
    if (!Array.isArray(args.pattern_beats) || args.pattern_beats.length === 0) {
      return { error: "pattern_beats must be a non-empty array of beat positions" };
    }
    if (args.pattern_beats.length > MAX_ONSETS) {
      return {
        error: `pattern_beats has ${args.pattern_beats.length} entries — the analyzer accepts at most ${MAX_ONSETS}`,
      };
    }
    const beats = asFiniteNonNegative(args.pattern_beats);
    if (beats === null) {
      return { error: "pattern_beats must contain only finite, non-negative beat positions" };
    }
    // Sort + dedupe: a repeated position would let one tap "fill" two
    // expected onsets at the same instant and inflate the miss count.
    expectedMs = [...new Set(beats)].sort((a, b) => a - b).map((b) => b * interBeatMs);
  } else {
    // Default grid: every whole beat across the span of the taps, edges
    // snapped to the nearest beat so an on-time performance of N beats
    // faces exactly N expected onsets regardless of where in the piece
    // the learner started.
    const first = onsets[0];
    const last = onsets[onsets.length - 1];
    const startBeat = Math.max(0, Math.round(first / interBeatMs));
    const endBeat = Math.max(startBeat, Math.round(last / interBeatMs));
    if (endBeat - startBeat + 1 > MAX_GRID_ONSETS) {
      return {
        error:
          `taps span ${endBeat - startBeat + 1} beats at ${tempo} bpm — too long for the default ` +
          "grid; pass pattern_beats or trim the onsets",
      };
    }
    expectedMs = [];
    for (let b = startBeat; b <= endBeat; b++) expectedMs.push(b * interBeatMs);
  }

  // Greedy nearest-match, played onsets in time order. Signed error is
  // played − expected: negative means the tap landed early.
  const expectedTaken = new Array<boolean>(expectedMs.length).fill(false);
  const signedErrors: number[] = [];
  for (const t of onsets) {
    let bestIdx = -1;
    let bestAbs = Infinity;
    for (let i = 0; i < expectedMs.length; i++) {
      if (expectedTaken[i]) continue;
      const abs = Math.abs(t - expectedMs[i]);
      if (abs < bestAbs) {
        bestAbs = abs;
        bestIdx = i;
      }
    }
    if (bestIdx >= 0 && bestAbs <= toleranceMs) {
      expectedTaken[bestIdx] = true;
      signedErrors.push(t - expectedMs[bestIdx]);
    }
  }

  const matched = signedErrors.length;
  const missed = expectedMs.length - matched;
  const extra = onsets.length - matched;

  let meanAbsErrorMs: number | null = null;
  let maxErrorMs: number | null = null;
  let tendency: "rushing" | "dragging" | "steady" | null = null;
  if (matched > 0) {
    const absErrors = signedErrors.map(Math.abs);
    meanAbsErrorMs = round1(absErrors.reduce((a, b) => a + b, 0) / matched);
    maxErrorMs = round1(Math.max(...absErrors));
    const meanSigned = signedErrors.reduce((a, b) => a + b, 0) / matched;
    tendency =
      meanSigned < -TENDENCY_THRESHOLD_MS
        ? "rushing"
        : meanSigned > TENDENCY_THRESHOLD_MS
          ? "dragging"
          : "steady";
  }

  // Steadiness needs at least two consecutive intervals (three taps) —
  // a single interval has zero spread by definition, which would read as
  // "tight" without any evidence of consistency.
  let steadiness: "tight" | "moderate" | "loose" | null = null;
  if (onsets.length >= 3) {
    const intervals: number[] = [];
    for (let i = 1; i < onsets.length; i++) intervals.push(onsets[i] - onsets[i - 1]);
    const mean = intervals.reduce((a, b) => a + b, 0) / intervals.length;
    const variance =
      intervals.reduce((a, b) => a + (b - mean) ** 2, 0) / intervals.length;
    const stddev = Math.sqrt(variance);
    steadiness =
      stddev <= interBeatMs * STEADY_TIGHT_RATIO
        ? "tight"
        : stddev <= interBeatMs * STEADY_MODERATE_RATIO
          ? "moderate"
          : "loose";
  }

  return {
    matched,
    missed,
    extra,
    mean_abs_error_ms: meanAbsErrorMs,
    max_error_ms: maxErrorMs,
    tendency,
    steadiness,
    note: "deterministic timing analysis of typed tap events — no audio was recorded or analyzed",
  };
}
