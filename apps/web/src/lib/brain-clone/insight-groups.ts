/**
 * Brain Clone — parent-friendly insight groups (design doc 03 §3).
 *
 * The 11 `ProfileCategory`s roll up to the parent-facing group taxonomy shown on §3 insight
 * cards: Strength · Starting point · Access support · Sensory & regulation · Attention & pacing ·
 * Motivation · Tutor strategy (+ the "Still learning" variant for needs-more-evidence decisions).
 * Pure mapping — no invented content.
 */

import type { Decision, ProfileCategory } from "./types";

export type InsightGroup =
  | "strength"
  | "starting_point"
  | "access_support"
  | "sensory_regulation"
  | "attention_pacing"
  | "motivation"
  | "tutor_strategy"
  | "still_learning";

export const GROUP_LABELS: Record<InsightGroup, string> = {
  strength: "Strength",
  starting_point: "Starting point",
  access_support: "Access support",
  sensory_regulation: "Sensory & regulation",
  attention_pacing: "Attention & pacing",
  motivation: "Motivation",
  tutor_strategy: "Tutor strategy",
  still_learning: "Still learning",
};

const CATEGORY_TO_GROUP: Record<ProfileCategory, InsightGroup> = {
  strengths: "strength",
  interests: "strength",
  academic_starting_points: "starting_point",
  communication: "access_support",
  accessibility: "access_support",
  accommodations: "access_support",
  sensory_support: "sensory_regulation",
  attention_pacing: "attention_pacing",
  motivation: "motivation",
  curriculum_context: "tutor_strategy",
  tutor_strategies: "tutor_strategy",
};

/** The group for a decision — needs-more-evidence decisions surface as "Still learning". */
export function groupForDecision(d: Decision): InsightGroup {
  if (d.provenance.needsMoreEvidence) return "still_learning";
  return CATEGORY_TO_GROUP[d.category];
}

export function groupLabelFor(d: Decision): string {
  return GROUP_LABELS[groupForDecision(d)];
}

/** Stable display order for the §3 grid. */
export const GROUP_ORDER: InsightGroup[] = [
  "strength",
  "starting_point",
  "access_support",
  "sensory_regulation",
  "attention_pacing",
  "motivation",
  "tutor_strategy",
  "still_learning",
];

/** Order decisions for the §3 grid: by group, still-learning last, stable within group. */
export function orderDecisions(decisions: Decision[]): Decision[] {
  const rank = new Map(GROUP_ORDER.map((g, i) => [g, i]));
  return [...decisions].sort(
    (a, b) => (rank.get(groupForDecision(a)) ?? 99) - (rank.get(groupForDecision(b)) ?? 99),
  );
}
