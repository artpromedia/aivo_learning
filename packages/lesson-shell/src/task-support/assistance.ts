/**
 * Assistance → evidence effect (server-derived, per dimension).
 *
 * The server classifies every served support from its authored definition
 * and keeps the record in the session's durable ledger. At scoring time
 * the effect on EACH measured dimension is derived from that history — not
 * from what the client currently shows — so a model sentence hidden before
 * submission still limits the claim (it cannot be laundered into
 * independent production).
 *
 * Access is never help: an accommodation (read-aloud, repeat, AAC symbol
 * labels, a reviewed meaning-preserving presentation) keeps independence
 * and only adds an access condition to the receipt. The input device
 * (tap, switch, partner-assisted, eye gaze) is not assistance at all.
 */
import type { ObservationIndependence } from "../types.js";
import type { AssistanceRecord, DimensionResult } from "./schemas.js";
import {
  type AssistanceKind,
  type ConstructRole,
  type DimensionReasonCode,
  type DimensionStatus,
  type EvidenceDimension,
  type TaskDemand,
  weakerDemand,
} from "./vocabulary.js";

export interface AssistanceEffect {
  independence: ObservationIndependence;
  /** The strongest demand the affected dimension can still evidence; null = unchanged. */
  demandCeiling: TaskDemand | null;
  reasonCode: DimensionReasonCode | null;
  /** The item's answer was modelled: it can no longer be a fresh independent check. */
  exposesAnswer: boolean;
  /** Mirrors @aivo/pedagogy SupportClass so adult surfaces share one vocabulary. */
  supportClass: "access" | "instructional";
  /** Mirrors @aivo/pedagogy EvidenceEffect. */
  evidenceEffect: "access_only" | "supported";
}

export const ASSISTANCE_EFFECTS: Readonly<Record<AssistanceKind, AssistanceEffect>> = {
  accommodation: {
    independence: "independent",
    demandCeiling: null,
    reasonCode: null,
    exposesAnswer: false,
    supportClass: "access",
    evidenceEffect: "access_only",
  },
  strategy_prompt: {
    independence: "supported",
    demandCeiling: null,
    reasonCode: "assistance_strategy_prompt",
    exposesAnswer: false,
    supportClass: "instructional",
    evidenceEffect: "supported",
  },
  linguistic_cue: {
    independence: "supported",
    demandCeiling: "cued_formulation",
    reasonCode: "assistance_linguistic_cue",
    exposesAnswer: false,
    supportClass: "instructional",
    evidenceEffect: "supported",
  },
  partial_model: {
    independence: "supported",
    demandCeiling: "cued_formulation",
    reasonCode: "assistance_partial_model",
    exposesAnswer: false,
    supportClass: "instructional",
    evidenceEffect: "supported",
  },
  complete_model: {
    independence: "guided",
    demandCeiling: "reconstruction",
    reasonCode: "assistance_complete_model",
    exposesAnswer: true,
    supportClass: "instructional",
    evidenceEffect: "supported",
  },
  answer_reveal: {
    independence: "guided",
    demandCeiling: "reconstruction",
    reasonCode: "assistance_answer_reveal",
    exposesAnswer: true,
    supportClass: "instructional",
    evidenceEffect: "supported",
  },
};

const INDEPENDENCE_RANK: Record<ObservationIndependence, number> = { independent: 2, supported: 1, guided: 0 };

function weakerIndependence(a: ObservationIndependence, b: ObservationIndependence): ObservationIndependence {
  return INDEPENDENCE_RANK[a] <= INDEPENDENCE_RANK[b] ? a : b;
}

export function assistanceTouches(record: Pick<AssistanceRecord, "affects">, dimension: EvidenceDimension): boolean {
  return record.affects === "all" || record.affects.includes(dimension);
}

export interface DimensionEvidenceInput {
  dimension: EvidenceDimension;
  role: ConstructRole;
  status: DimensionStatus;
  /** What the task elicited for this dimension before assistance (copy detection already applied). */
  demand: TaskDemand;
  assistance: readonly AssistanceRecord[];
  /** Reason codes the scorer attached (outside_rubric, not_elicited, …). */
  reasonCodes: readonly DimensionReasonCode[];
  feedbackCode: string | null;
}

/**
 * The receipt row for one dimension: independence, the demand actually
 * evidenced, and whether it may count toward mastery. Only a qualified
 * verdict (demonstrated / not_demonstrated) on a TARGET dimension, produced
 * independently, counts; bridge and companion rows are recorded beside it.
 */
export function deriveDimensionEvidence(input: DimensionEvidenceInput): DimensionResult {
  let independence: ObservationIndependence = "independent";
  let demand = input.demand;
  const reasons = new Set<DimensionReasonCode>(input.reasonCodes);
  const access = new Set<string>();
  for (const record of input.assistance) {
    if (!assistanceTouches(record, input.dimension)) continue;
    const effect = ASSISTANCE_EFFECTS[record.kind];
    if (record.kind === "accommodation") {
      if (record.category) access.add(record.category);
      continue;
    }
    independence = weakerIndependence(independence, effect.independence);
    if (effect.demandCeiling) demand = weakerDemand(demand, effect.demandCeiling);
    if (effect.reasonCode) reasons.add(effect.reasonCode);
    if (record.source === "adaptive_exposure" || record.source === "practice_classification") reasons.add("answer_exposed");
  }
  if (input.role === "bridge") reasons.add("bridge_role");
  if (input.role === "companion") reasons.add("companion_role");
  const qualified = input.status === "demonstrated" || input.status === "not_demonstrated";
  const scoredDemand = demand !== "unscored_expression" && demand !== "access_support";
  const countsTowardMastery = qualified && scoredDemand && independence === "independent" && input.role === "target";
  return {
    dimension: input.dimension,
    role: input.role,
    status: input.status,
    demand,
    independence,
    countsTowardMastery,
    reasonCodes: [...reasons].sort(),
    feedbackCode: input.feedbackCode,
    accessConditions: [...access].sort(),
  };
}

/** The demand a whole attempt evidenced: the weakest demand among its scored target rows. */
export function evidencedDemandOf(declared: TaskDemand, rows: readonly DimensionResult[]): TaskDemand {
  let demand = declared;
  for (const row of rows) {
    if (row.role !== "target" || row.status === "not_assessed") continue;
    demand = weakerDemand(demand, row.demand);
  }
  return demand;
}
