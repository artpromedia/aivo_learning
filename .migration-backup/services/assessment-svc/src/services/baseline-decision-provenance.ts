/**
 * Baseline → personalization DECISION PROVENANCE.
 *
 * The audit (§16) requires that when the baseline changes a learner's lessons,
 * we persist WHAT was decided, the evidence used, the rule/model version, a
 * confidence, and the effective date. This pure helper builds that record from
 * a finalized baseline result; the route inserts it into the existing
 * append-only `brain_profile_changes` table (source = "baseline_theta"), which
 * already drives the parent "what changed" timeline.
 *
 * Pure: no DB, no clock (the caller passes `effectiveAt` so records are
 * deterministic/testable).
 */
export type FrustrationTolerance = "low" | "moderate" | "high";

export interface BaselineDecisionInput {
  learnerId: string;
  tenantId?: string | null;
  theta: number;
  subjectThetas?: Record<string, number> | null;
  itemsAdministered: number;
  frustrationRate: number;
  modalityFit: ReadonlyArray<{ modality: string; accuracy: number; n?: number }>;
  deliveryLevel?: string | null;
  gradeBand?: string | null;
  ruleVersion: string;
  effectiveAt: string; // ISO-8601, passed in for determinism
}

export interface BaselineDecisionRecord {
  learnerId: string;
  tenantId: string | null;
  source: "baseline_theta";
  kind: "structural";
  /** Profile fields this decision changed. */
  fields: string[];
  /** Human-readable provenance (the only narrative column the table has). */
  summary: string;
  requiresAck: false;
  /** Structured provenance — forward-compatible; today encoded in `summary`. */
  evidence: {
    thetaPlacement: number;
    subjectThetas: Record<string, number> | null;
    itemsAdministered: number;
    bestModality: string | null;
    frustrationTolerance: FrustrationTolerance;
    deliveryLevel: string | null;
    gradeBand: string | null;
  };
  ruleVersion: string;
  confidence: number;
  effectiveAt: string;
}

/** Same thresholds the adaptive engine uses to label frustration tolerance. */
export function frustrationToleranceFromRate(rate: number): FrustrationTolerance {
  if (rate > 0.4) return "low";
  if (rate > 0.2) return "moderate";
  return "high";
}

/** More administered items ⇒ tighter SE ⇒ higher confidence in the placement. */
export function confidenceFromItems(items: number): number {
  return Math.max(0.1, Math.min(0.95, Math.round((0.35 + items * 0.045) * 100) / 100));
}

export function buildBaselineDecisionRecord(input: BaselineDecisionInput): BaselineDecisionRecord {
  const bestModality = input.modalityFit.length ? input.modalityFit[0].modality : null;
  const tol = frustrationToleranceFromRate(input.frustrationRate);
  const confidence = confidenceFromItems(input.itemsAdministered);
  const subj =
    input.subjectThetas && Object.keys(input.subjectThetas).length
      ? ` per-subject {${Object.entries(input.subjectThetas)
          .map(([k, v]) => `${k}:${v}`)
          .join(", ")}}`
      : "";
  const summary =
    `Baseline placement set from θ=${input.theta.toFixed(2)}${subj}` +
    (input.deliveryLevel ? ` → delivery_level=${input.deliveryLevel}` : "") +
    `. Evidence: ${input.itemsAdministered} adaptive items, best modality ${bestModality ?? "n/a"}, ` +
    `frustration tolerance ${tol}. Rule ${input.ruleVersion}, confidence ${confidence}, ` +
    `effective ${input.effectiveAt}. Educational personalization signal — not a diagnosis.`;

  return {
    learnerId: input.learnerId,
    tenantId: input.tenantId ?? null,
    source: "baseline_theta",
    kind: "structural",
    fields: ["curriculum_alignment.delivery_level", "curriculum_alignment.delivery_levels"],
    summary,
    requiresAck: false,
    evidence: {
      thetaPlacement: input.theta,
      subjectThetas: input.subjectThetas ?? null,
      itemsAdministered: input.itemsAdministered,
      bestModality,
      frustrationTolerance: tol,
      deliveryLevel: input.deliveryLevel ?? null,
      gradeBand: input.gradeBand ?? null,
    },
    ruleVersion: input.ruleVersion,
    confidence,
    effectiveAt: input.effectiveAt,
  };
}
