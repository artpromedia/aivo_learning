/**
 * Entry-check policy registry + server-owned task banks (design handoff
 * §15/§16, briefs P2/P2b; Child-Profile Adaptive Teaching pack A03/B4).
 *
 * A (domain, concept) entry check exists ONLY when a registered policy
 * covers it, and each policy owns its task bank: sequence, construct
 * lookup and choice scoring are per policy, never module-global, so a
 * second domain or concept is a registry entry, not a route branch.
 *
 * EC-MUSIC@v1 — the domain-wide Cadence check. The task bank is server-owned:
 * the client is handed the projection of the next task and never sees an
 * answer key. pitch_discrimination is NOT served in v1 (pitchQualified
 * false) — no pitch tasks exist in either task set and the construct is
 * reported not_assessed with reason not_qualified (or access_barrier when
 * audio failed).
 */

import {
  SCIENCE_CELLS_CONSTRUCT_SKILLS,
  SCIENCE_CELLS_EVIDENCE_RULE,
  scienceCellsConstructFor,
  scienceCellsSequence,
  scoreScienceCellsChoice,
  type ConceptChoiceTask,
} from "./science-cells.js";
import {
  SCIENCE_ECOSYSTEMS_CONSTRUCT_SKILLS,
  SCIENCE_ECOSYSTEMS_EVIDENCE_RULE,
  scienceEcosystemsConstructFor,
  scienceEcosystemsSequence,
  scoreScienceEcosystemsChoice,
} from "./science-ecosystems.js";

export type { ConceptChoiceTask } from "./science-cells.js";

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
export type EntryCheckTask = TimingTask | ChoiceTask | ConceptChoiceTask;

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
  /** The prerequisite skill this construct is evidence for (concept checks). */
  skillId?: string;
}

/** A policy's server-owned task bank. */
export interface EntryCheckTaskBank {
  sequence(taskSet: "auditory" | "visual"): EntryCheckTask[];
  constructFor(taskId: string): string | null;
  /**
   * Choice scoring: true/false for an answer; null for a valid "not sure
   * yet" response (recorded, never a miss); undefined when the option id
   * is not offered by the task (a client error → 400).
   */
  scoreChoice(taskId: string, choiceId: string): boolean | null | undefined;
}

export interface EntryCheckPolicy {
  version: string;
  domain: string;
  /** Concept the check diagnoses; null = a domain-wide check. */
  conceptId: string | null;
  bound: number;
  maxInconclusiveRetriesPerOpportunity: number;
  constructs: EntryCheckConstruct[];
  /** Items are served only where the content review policy allows. */
  contentReviewStatus: "reviewed" | "draft_pending_review";
  bank: EntryCheckTaskBank;
}

export const EC_MUSIC_V1: EntryCheckPolicy = {
  version: "EC-MUSIC@v1",
  domain: "music",
  conceptId: null,
  bound: 5,
  maxInconclusiveRetriesPerOpportunity: 2,
  constructs: [
    { constructId: "rhythm_timing", rubricVersion: "CAD-BEAT@v1", qualified: true },
    { constructId: "rhythm_notation", rubricVersion: "CAD-BEAT@v1", qualified: true },
    { constructId: "pitch_discrimination", rubricVersion: "CAD-BEAT@v1", qualified: false },
  ],
  contentReviewStatus: "reviewed",
  bank: {
    sequence: (taskSet) => taskSequence(taskSet),
    constructFor: (taskId) => constructForTask(taskId),
    scoreChoice: (taskId, choiceId) => {
      const def = NOTATION.find((d) => d.taskId === taskId);
      if (!def || !def.options.some((o) => o.id === choiceId)) return undefined;
      return choiceId === def.key;
    },
  },
};

/**
 * EC-SCI-CELLS@v1 — "Let's see where to start" for plant and animal cells
 * (see science-cells.ts for the items and the governance note). Constructs
 * are concept prerequisites, each mapped to the walk node it evidences;
 * they are `qualified: true` in the registry's sense (served, scored
 * server-side) while the evidence they produce stays `provisional`.
 */
export const EC_SCI_CELLS_V1: EntryCheckPolicy = {
  version: "EC-SCI-CELLS@v1",
  domain: "science",
  conceptId: "science.cells.plant-animal",
  bound: 6,
  maxInconclusiveRetriesPerOpportunity: 1,
  constructs: Object.entries(SCIENCE_CELLS_CONSTRUCT_SKILLS).map(([constructId, skillId]) => ({
    constructId,
    rubricVersion: SCIENCE_CELLS_EVIDENCE_RULE,
    qualified: true,
    skillId,
  })),
  contentReviewStatus: "draft_pending_review",
  bank: {
    sequence: (taskSet) => scienceCellsSequence(taskSet),
    constructFor: (taskId) => scienceCellsConstructFor(taskId),
    scoreChoice: (taskId, choiceId) => scoreScienceCellsChoice(taskId, choiceId),
  },
};

export const EC_SCI_ECOSYSTEMS_V1: EntryCheckPolicy = {
  version: SCIENCE_ECOSYSTEMS_EVIDENCE_RULE,
  domain: "science",
  conceptId: "science.ecosystems.matter-energy",
  bound: 2,
  maxInconclusiveRetriesPerOpportunity: 1,
  constructs: Object.entries(SCIENCE_ECOSYSTEMS_CONSTRUCT_SKILLS).map(([constructId, skillId]) => ({
    constructId,
    rubricVersion: SCIENCE_ECOSYSTEMS_EVIDENCE_RULE,
    qualified: true,
    skillId,
  })),
  contentReviewStatus: "draft_pending_review",
  bank: {
    sequence: (taskSet) => scienceEcosystemsSequence(taskSet),
    constructFor: (taskId) => scienceEcosystemsConstructFor(taskId) ?? null,
    scoreChoice: (taskId, choiceId) => scoreScienceEcosystemsChoice(taskId, choiceId),
  },
};

const POLICIES: EntryCheckPolicy[] = [EC_MUSIC_V1, EC_SCI_CELLS_V1, EC_SCI_ECOSYSTEMS_V1];

/**
 * The policy for a domain (+ concept). A domain-wide request (no concept)
 * resolves only a domain-wide policy; a concept request resolves only that
 * concept's policy — a science request never silently becomes a different
 * concept's check.
 */
export function entryCheckPolicyFor(domain: string, conceptId?: string | null): EntryCheckPolicy | null {
  const concept = conceptId ?? null;
  return POLICIES.find((p) => p.domain === domain && p.conceptId === concept) ?? null;
}

/** Concept policies registered for a domain (for discovery surfaces). */
export function conceptEntryChecksFor(domain: string): EntryCheckPolicy[] {
  return POLICIES.filter((p) => p.domain === domain && p.conceptId !== null);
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
