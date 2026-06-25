/**
 * Brain Clone — evidence provenance, confidence, and conflict handling (prompt §8, §9).
 *
 * Every conclusion shown during or after the animation retains its source. An AIVO inference must
 * never be displayed as though it came from a teacher, therapist, or direct observation. When sources
 * disagree we record the conflict, lower confidence, and choose the safer access configuration.
 */

import {
  type ConfidenceLevel,
  type Conflict,
  type Decision,
  type EvidenceRef,
  type ProfileCategory,
  type Provenance,
  type SourceType,
  HUMAN_OR_OBSERVED_SOURCES,
} from "./types";

/** Human-readable chip label for a source (prompt §8). */
export const SOURCE_LABELS: Record<SourceType, string> = {
  parent_report: "From parent assessment",
  caregiver_report: "Reported by caregiver",
  teacher_report: "Reported by teacher",
  therapist_report: "Recommended by therapist",
  learner_baseline: "Observed during baseline",
  lesson_observation: "Observed during lessons",
  iep_document: "From IEP",
  support_plan: "From support plan",
  accessibility_preference: "Accessibility preference you set",
  curriculum_context: "From curriculum context",
  system_inference: "AIVO inference",
};

/** The chip text for a source. */
export function chipFor(source: SourceType): string {
  return SOURCE_LABELS[source];
}

/** Build an evidence reference with the correct chip label. */
export function evidence(source: SourceType, detail?: string): EvidenceRef {
  return { source, label: chipFor(source), detail };
}

export function isInferenceSource(source: SourceType): boolean {
  return source === "system_inference";
}

export function isHumanOrObserved(source: SourceType): boolean {
  return HUMAN_OR_OBSERVED_SOURCES.includes(source);
}

/** Count of distinct human/observed (non-inference) sources backing a conclusion. */
export function distinctCorroboratingSources(sources: EvidenceRef[]): number {
  const set = new Set<SourceType>();
  for (const s of sources) {
    if (isHumanOrObserved(s.source)) set.add(s.source);
  }
  return set.size;
}

/**
 * Derive a confidence level from the evidence (mirrors the LMS three-level rule):
 *   • ≥2 independent human/observed sources  → high
 *   • exactly 1 human/observed source        → medium
 *   • only an AIVO inference (no human/observed evidence) → needs_more_evidence
 *   • nothing at all                         → needs_more_evidence
 * A single source corroborated by the learner baseline is treated as high (two independent signals).
 */
export function deriveConfidence(sources: EvidenceRef[]): ConfidenceLevel {
  const distinct = distinctCorroboratingSources(sources);
  if (distinct >= 2) return "high";
  if (distinct === 1) {
    // One human/observed source plus an AIVO inference that agrees stays "medium", not high.
    return "medium";
  }
  // No human/observed evidence — at best an inference.
  const hasInference = sources.some((s) => isInferenceSource(s.source));
  return hasInference ? "needs_more_evidence" : "needs_more_evidence";
}

/** Assemble provenance for a conclusion from its evidence list. */
export function buildProvenance(sources: EvidenceRef[]): Provenance {
  const confidence = deriveConfidence(sources);
  const hasHuman = sources.some((s) => isHumanOrObserved(s.source));
  const isInference = !hasHuman; // a conclusion with no human/observed evidence is an inference
  return {
    sources,
    confidence,
    isInference,
    needsMoreEvidence: confidence === "needs_more_evidence",
  };
}

/**
 * Guard: an AIVO inference must never claim a human/observed chip, and a conclusion flagged as an
 * inference must not carry human/observed evidence presented as fact. Returns the list of problems
 * (empty when sound). Used by tests and by the storyboard assembler before render.
 */
export function inferenceIntegrityProblems(decision: Decision): string[] {
  const problems: string[] = [];
  const { provenance } = decision;
  const hasHuman = provenance.sources.some((s) => isHumanOrObserved(s.source));
  const hasInference = provenance.sources.some((s) => isInferenceSource(s.source));

  if (provenance.isInference && hasHuman) {
    problems.push(`${decision.id}: marked as AIVO inference but lists a human/observed source`);
  }
  if (!provenance.isInference && !hasHuman && hasInference) {
    problems.push(`${decision.id}: backed only by an AIVO inference but not marked as an inference`);
  }
  // A chip must match its source — never relabel an inference as a human source.
  for (const s of provenance.sources) {
    if (s.label !== SOURCE_LABELS[s.source]) {
      problems.push(`${decision.id}: source ${s.source} relabeled as "${s.label}"`);
    }
  }
  return problems;
}

export function assertInferenceIntegrity(decision: Decision): void {
  const problems = inferenceIntegrityProblems(decision);
  if (problems.length) throw new Error(`Provenance integrity violation: ${problems.join("; ")}`);
}

/* --------------------------------------------------------------------------------------------------
 * Conflict detection (prompt §9)
 * ------------------------------------------------------------------------------------------------ */

/** A pair of disagreeing signals about the same area, prior to resolution. */
export interface ConflictSignal {
  category: ProfileCategory;
  /** Short description of the disagreement, e.g. "attention endurance". */
  area: string;
  optimistic: EvidenceRef; // the more capable / less supportive reading
  cautious: EvidenceRef; // the more supportive / safer reading
}

const SUPPORTIVE_PARENT_COPY =
  "We received different information about this area. AIVO will start with the more supportive option " +
  "and continue learning from {name}'s experience.";

/**
 * Turn disagreeing signals into recorded conflicts. AIVO does NOT silently pick a winner: it records
 * the disagreement, lowers confidence, and adopts the safer (more supportive) configuration, then
 * surfaces it in parent review.
 */
export function detectConflicts(signals: ConflictSignal[], firstName: string): Conflict[] {
  const name = firstName.trim() || "your learner";
  return signals.map((sig, i) => ({
    id: `conflict_${sig.category}_${i}`,
    category: sig.category,
    description: `Different information about ${sig.area}.`,
    sources: [sig.optimistic, sig.cautious],
    resolution: "safer_option" as const,
    parentCopy: SUPPORTIVE_PARENT_COPY.replace(/\{name\}/g, name),
  }));
}

/** Lower a conclusion's confidence by one notch because of an unresolved conflict. */
export function lowerConfidence(level: ConfidenceLevel): ConfidenceLevel {
  switch (level) {
    case "high":
      return "medium";
    case "medium":
      return "low";
    case "low":
      return "needs_more_evidence";
    case "needs_more_evidence":
      return "needs_more_evidence";
  }
}

/* --------------------------------------------------------------------------------------------------
 * Contributor summary (prompt §3) — only authorized, submitted sources are ever counted.
 * ------------------------------------------------------------------------------------------------ */

export interface ContributorSummary {
  /** Number of distinct sources actually used to build the profile. */
  usedCount: number;
  /** Labels of the sources used (deduped, stable order). */
  used: string[];
}

/**
 * Summarize the contributors actually folded into a profile. Inferences are not contributors; only
 * authorized, submitted human/observed/document sources count. Never claims a source not submitted.
 */
export function summarizeContributors(decisions: Decision[]): ContributorSummary {
  const used = new Map<SourceType, string>();
  for (const d of decisions) {
    for (const s of d.provenance.sources) {
      if (isHumanOrObserved(s.source)) used.set(s.source, s.label);
    }
  }
  return { usedCount: used.size, used: [...used.values()] };
}
