/**
 * EC-MUSIC@v1 — entry-check policy registry + server-owned task bank
 * (design handoff §15/§16, briefs P2/P2b). A domain's entry check exists
 * ONLY when a registered policy covers it. The task bank is server-owned:
 * the client is handed the projection of the next task and never sees an
 * answer key. pitch_discrimination is NOT served in v1 (pitchQualified
 * false) — no pitch tasks exist in either task set and the construct is
 * reported not_assessed with reason not_qualified (or access_barrier when
 * audio failed).
 */

export interface TimingTask {
  taskId: string;
  constructId: "rhythm_timing";
  kind: "timing";
  modality: "auditory" | "visual_pulse";
  bpm: number;
  leadInBeats: number;
  tapBeats: number;
}
export interface ChoiceTask {
  taskId: string;
  constructId: "rhythm_notation";
  kind: "choice";
  modality: "visual";
  /** Beat pulse the learner heard/saw, e.g. [1,1,2]. */
  pulse: number[];
  options: { id: string; pattern: string[] }[];
}
export type EntryCheckTask = TimingTask | ChoiceTask;

interface TimingDef { taskId: string; bpm: number; leadInBeats: number; tapBeats: number }
interface ChoiceDef { taskId: string; pulse: number[]; options: { id: string; pattern: string[] }[]; key: string }

const TIMING: TimingDef[] = [
  { taskId: "t1", bpm: 80, leadInBeats: 4, tapBeats: 4 },
  { taskId: "t2", bpm: 96, leadInBeats: 4, tapBeats: 4 },
  { taskId: "t3", bpm: 72, leadInBeats: 4, tapBeats: 4 },
];

const NOTATION: ChoiceDef[] = [
  {
    taskId: "n1",
    pulse: [1, 1, 2],
    options: [
      { id: "a", pattern: ["q", "q", "h"] },
      { id: "b", pattern: ["h", "q", "q"] },
      { id: "c", pattern: ["q", "h", "q"] },
    ],
    key: "a",
  },
  {
    taskId: "n2",
    pulse: [2, 1, 1],
    options: [
      { id: "a", pattern: ["q", "q", "h"] },
      { id: "b", pattern: ["h", "q", "q"] },
      { id: "c", pattern: ["q", "q", "q", "q"] },
    ],
    key: "b",
  },
];

export interface EntryCheckConstruct {
  constructId: string;
  rubricVersion: string;
  qualified: boolean;
}

export interface EntryCheckPolicy {
  version: string;
  domain: string;
  bound: number;
  maxInconclusiveRetriesPerOpportunity: number;
  constructs: EntryCheckConstruct[];
}

export const EC_MUSIC_V1: EntryCheckPolicy = {
  version: "EC-MUSIC@v1",
  domain: "music",
  bound: 5,
  maxInconclusiveRetriesPerOpportunity: 2,
  constructs: [
    { constructId: "rhythm_timing", rubricVersion: "CAD-BEAT@v1", qualified: true },
    { constructId: "rhythm_notation", rubricVersion: "CAD-BEAT@v1", qualified: true },
    { constructId: "pitch_discrimination", rubricVersion: "CAD-BEAT@v1", qualified: false },
  ],
};

const POLICIES: EntryCheckPolicy[] = [EC_MUSIC_V1];

export function entryCheckPolicyFor(domain: string): EntryCheckPolicy | null {
  return POLICIES.find((p) => p.domain === domain) ?? null;
}

/**
 * The cadence sequence for a task set. Auditory = t1, n1, t2, n2, t3 with
 * timing modality "auditory"; visual = the SAME order with modality
 * "visual_pulse" (rhythm timing to a visual pulse is still valid rhythm-
 * timing evidence; it is never pitch).
 */
export function taskSequence(taskSet: "auditory" | "visual"): EntryCheckTask[] {
  const timingMod = taskSet === "auditory" ? "auditory" : "visual_pulse";
  const seq: EntryCheckTask[] = [];
  const defs: Array<TimingDef | ChoiceDef> = [TIMING[0], NOTATION[0], TIMING[1], NOTATION[1], TIMING[2]];
  for (const d of defs) {
    if ("bpm" in d) {
      seq.push({ taskId: d.taskId, constructId: "rhythm_timing", kind: "timing", modality: timingMod, bpm: d.bpm, leadInBeats: d.leadInBeats, tapBeats: d.tapBeats });
    } else {
      seq.push({ taskId: d.taskId, constructId: "rhythm_notation", kind: "choice", modality: "visual", pulse: d.pulse, options: d.options.map((o) => ({ id: o.id, pattern: o.pattern })) });
    }
  }
  return seq;
}

/** Server-side answer-key lookup for notation choices. */
export function choiceKeyFor(taskId: string): string | null {
  return NOTATION.find((d) => d.taskId === taskId)?.key ?? null;
}

/** Constructs the task belongs to, or null when the task id isn't in the bank. */
export function constructForTask(taskId: string): EntryCheckConstruct["constructId"] | null {
  if (TIMING.some((d) => d.taskId === taskId)) return "rhythm_timing";
  if (NOTATION.some((d) => d.taskId === taskId)) return "rhythm_notation";
  return null;
}

/** Why a construct ended not_assessed (adult-facing reason). */
export function notAssessedReason(constructId: string, accessBarriers: string[] | null | undefined): string {
  if (accessBarriers?.includes("audio_unavailable") && constructId === "pitch_discrimination") return "access_barrier";
  if (accessBarriers?.includes("audio_unavailable") && constructId === "rhythm_timing") return "access_barrier_possible";
  return "not_qualified";
}

/**
 * Rhythm-timing correctness (server side — the client never decides):
 * subtract calibrated latency from each tap offset, then correct iff the
 * median |adjusted offset| <= 120ms and the attempt had >= 3 taps.
 * Returns null when the attempt is inconclusive (missing latency or <3 taps).
 */
export function scoreRhythmTiming(tapOffsetsMs: number[], latencyMs: number | null): boolean | null {
  if (latencyMs == null || tapOffsetsMs.length < 3) return null;
  const adjusted = tapOffsetsMs
    .map((o) => Math.abs(o - latencyMs))
    .sort((a, b) => a - b);
  const mid = Math.floor(adjusted.length / 2);
  const median = adjusted.length % 2 === 0 ? (adjusted[mid - 1] + adjusted[mid]) / 2 : adjusted[mid];
  return median <= 120;
}
