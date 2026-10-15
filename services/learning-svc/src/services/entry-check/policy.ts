/**
 * EC-MUSIC@v1 — entry-check policy registry (design handoff §15/§16, brief
 * P2). A domain's entry check exists ONLY when a registered policy version
 * covers it; domains without a policy return an unavailable check with a
 * reason — never a fabricated task list.
 *
 * Three packaged constructs in v1: rhythm_timing (auditory + visual pulse,
 * CAD-BEAT@v1 rubric), rhythm_notation (visual choice) and
 * pitch_discrimination (auditory) — declared but not qualified in v1
 * (pitchQualified=false), so attempts score not_assessed.
 */

export interface EntryCheckConstruct {
  constructId: string;
  /** Packaged task ids, one opportunity per task id, in cadence order. */
  taskIds: string[];
  modality: "auditory" | "visual" | "visual-pulse";
  /** Rubric version the scorer reports. */
  rubricVersion: string;
  /** Whether v1 can actually score this construct. */
  qualified: boolean;
}

export interface EntryCheckPolicy {
  version: string;
  domain: string;
  /** Opportunity cap across all constructs (the bounding cadence). */
  bound: number;
  /** Retries allowed per opportunity for inconclusive attempts. */
  maxInconclusiveRetriesPerOpportunity: number;
  constructs: EntryCheckConstruct[];
}

export const EC_MUSIC_V1: EntryCheckPolicy = {
  version: "EC-MUSIC@v1",
  domain: "music",
  bound: 5,
  maxInconclusiveRetriesPerOpportunity: 2,
  constructs: [
    {
      constructId: "rhythm_timing",
      taskIds: ["timing-taps-1", "timing-taps-2"],
      modality: "auditory",
      rubricVersion: "CAD-BEAT@v1",
      qualified: true,
    },
    {
      constructId: "rhythm_notation",
      taskIds: ["notation-choice-1"],
      modality: "visual",
      rubricVersion: "CAD-BEAT@v1",
      qualified: true,
    },
    {
      constructId: "pitch_discrimination",
      taskIds: ["pitch-disc-1", "pitch-disc-2"],
      modality: "auditory",
      rubricVersion: "CAD-BEAT@v1",
      /** pitchQualified=false in v1 — attempts land not_assessed. */
      qualified: false,
    },
  ],
};

const POLICIES: EntryCheckPolicy[] = [EC_MUSIC_V1];

export function entryCheckPolicyFor(domain: string): EntryCheckPolicy | null {
  return POLICIES.find((p) => p.domain === domain) ?? null;
}

/**
 * Rhythm-timing correctness (server side — the client never decides):
 * subtract deviceLatencyMs from each tap offset, then correct iff the
 * median |adjusted offset| <= 120ms and the attempt had >= 3 taps.
 * Returns null when the attempt is inconclusive (missing latency or <3 taps).
 */
export function scoreRhythmTiming(tapOffsetsMs: number[], deviceLatencyMs: number | null): boolean | null {
  if (deviceLatencyMs == null || tapOffsetsMs.length < 3) return null;
  const adjusted = tapOffsetsMs
    .map((o) => Math.abs(o - deviceLatencyMs))
    .sort((a, b) => a - b);
  const mid = Math.floor(adjusted.length / 2);
  const median = adjusted.length % 2 === 0 ? (adjusted[mid - 1] + adjusted[mid]) / 2 : adjusted[mid];
  return median <= 120;
}
