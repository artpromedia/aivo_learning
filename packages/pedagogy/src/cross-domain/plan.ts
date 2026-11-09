/**
 * cross-domain-support-plan/v1 — the bounded, optional plan a target lesson
 * may bind at prepare.
 *
 * Order of authority (the plan cannot reorder it):
 *   1. the TARGET is resolved first, by its own curriculum/placement/
 *      prerequisite authority; the plan receives it and never changes it;
 *   2. shared access context may change PRESENTATION, and only with a
 *      support that leaves the target's measured constructs intact (the
 *      existing SUPPORT_CATALOG `changesConstructs` × the subject access
 *      policy's task constructs). A construct-changing support is excluded
 *      and the assessment conditions stay as they are;
 *   3. reviewed, unexpired relations whose source evidence qualifies may add
 *      a short explicit bridge before the target work. Weak, conflicting,
 *      stale or absent evidence adds nothing but an uncertainty code — the
 *      lesson teaches and checks the target as usual;
 *   4. nothing in the plan credits, blocks or demotes. There is no credit
 *      field to set. The target's fresh evidence decides everything after.
 *
 * Every considered relation is listed with its decision and reason, so an
 * adult view can explain the plan without reading raw source work.
 */
import { SUPPORT_CATALOG, type LearningConstruct, type SupportKey } from "../adaptive/support-requirements.js";
import { relationIsServable, relationsDigest, type BridgeTool, type CrossDomainRelation } from "./relations.js";
import type { SharedCapabilityProjection } from "./projection.js";
import type { TransferHypothesis } from "./trial.js";

export const CROSS_DOMAIN_SUPPORT_PLAN_SCHEMA = "cross-domain-support-plan/v1" as const;

export type PlanActionKind = "presentation_access" | "strategy_bridge" | "representation_bridge" | "prerequisite_bridge" | "vocabulary_bridge";

export interface PlanAction {
  kind: PlanActionKind;
  relationId: string | null;
  relationVersion: number | null;
  /** Source evidence the action is justified by (ids only — never raw work). */
  sourceEvidenceIds: string[];
  /** Supports delivered by this action; each one preserves the target constructs. */
  supports: SupportKey[];
  /** Reviewed bridge copy (strategy/representation/prerequisite/vocabulary). */
  bridge: { title: string; learnerCue: string; modelChunks: string[]; tool?: BridgeTool } | null;
  /**
   * True until a target check has supported this action for this learner
   * (no hypothesis yet, or one that is not `supported_provisional`). Even
   * then the evidence stays early and context-bound — never "proven".
   */
  provisional: boolean;
  targetCheck: string;
  retainIf: string;
  rejectIf: string;
}

export type ConsideredDecision =
  | "applied"
  | "not_reviewed"
  | "expired_review"
  | "bridge_copy_missing"
  | "declined"
  | "cross_domain_not_permitted"
  | "source_evidence_insufficient"
  | "source_evidence_conflicting"
  | "source_evidence_stale"
  | "rejected_by_target_evidence"
  | "construct_changed_by_support";

export type PlanUncertainty =
  | "access_not_assessed"
  | "access_evidence_conflicting"
  | "access_evidence_provisional"
  | "source_evidence_weak_check_in_target"
  | "assessment_conditions_unchanged";

export interface CrossDomainSupportPlan {
  schema: typeof CROSS_DOMAIN_SUPPORT_PLAN_SCHEMA;
  /** The target exactly as the target authority resolved it. */
  target: { subject: string; skillId: string };
  pins: { projectionRevision: string; relationsDigest: string; computedAt: string };
  actions: PlanAction[];
  considered: Array<{ relationId: string; decision: ConsideredDecision }>;
  uncertainty: PlanUncertainty[];
  /** Supports the target evidence must record as delivered. */
  assessmentSupports: SupportKey[];
  /** Constant: nothing here moves mastery. Present so consumers can assert it. */
  creditPolicy: "none";
}

export interface PlanInput {
  target: { subject: string; skillId: string };
  /** Constructs the target task measures (subject access policy defaultTaskConstructs, or the task's own). */
  targetConstructs: readonly LearningConstruct[];
  relations: readonly CrossDomainRelation[];
  projection: SharedCapabilityProjection;
  hypotheses?: readonly TransferHypothesis[];
  controls: {
    /** Current consent/policy allows using this learner's other-domain evidence here. */
    crossDomainPermitted: boolean;
    declinedRelationIds?: readonly string[];
    declinedSupports?: readonly string[];
  };
  now: Date;
}

const DAY = 86_400_000;
const BRIDGE_KIND: Record<string, PlanActionKind> = {
  reasoning_strategy: "strategy_bridge",
  representation_bridge: "representation_bridge",
  conceptual_prerequisite: "prerequisite_bridge",
  vocabulary_relation: "vocabulary_bridge",
};

/** Whether delivering `support` leaves every target construct intact. */
export function supportPreservesConstructs(support: string, constructs: readonly LearningConstruct[]): boolean {
  const def = (SUPPORT_CATALOG as Record<string, { changesConstructs: readonly LearningConstruct[] } | undefined>)[support];
  if (!def) return false; // unknown support: never assumed safe
  return !def.changesConstructs.some((c) => constructs.includes(c));
}

export function planCrossDomainSupport(input: PlanInput): CrossDomainSupportPlan {
  const { target, projection, controls, now } = input;
  const plan: CrossDomainSupportPlan = {
    schema: CROSS_DOMAIN_SUPPORT_PLAN_SCHEMA,
    target: { ...target },
    pins: { projectionRevision: projection.revision, relationsDigest: relationsDigest(input.relations), computedAt: now.toISOString() },
    actions: [],
    considered: [],
    uncertainty: [],
    assessmentSupports: [],
    creditPolicy: "none",
  };
  const declinedSupports = new Set(controls.declinedSupports ?? []);
  const declinedRelations = new Set(controls.declinedRelationIds ?? []);
  const forTarget = input.relations.filter((r) => r.target.skillId === target.skillId);

  if (!controls.crossDomainPermitted) {
    plan.considered = forTarget.map((r) => ({ relationId: r.id, decision: "cross_domain_not_permitted" as const }));
    return plan;
  }

  // ---- 2. Access/language context → presentation (construct-checked) ----
  const { decoding, oralComprehension } = projection.access;
  if (decoding.status === "not_assessed") {
    plan.uncertainty.push("access_not_assessed");
  } else if (decoding.observedOutcome === "mixed") {
    plan.uncertainty.push("access_evidence_conflicting");
  } else if (decoding.observedOutcome === "difficulty" && oralComprehension.observedOutcome === "strong") {
    const wanted: SupportKey[] = ["read_aloud", "chunking"];
    const safe = wanted.filter((s) => !declinedSupports.has(s) && supportPreservesConstructs(s, input.targetConstructs));
    if (safe.length > 0) {
      const provisional = decoding.status !== "measured" || oralComprehension.status !== "measured";
      if (provisional) plan.uncertainty.push("access_evidence_provisional");
      plan.actions.push({
        kind: "presentation_access",
        relationId: null,
        relationVersion: null,
        sourceEvidenceIds: [...decoding.evidenceIds, ...oralComprehension.evidenceIds].sort(),
        supports: safe,
        bridge: null,
        provisional,
        targetCheck: "Fresh target items answered with the words read aloud; the target's own scorer decides.",
        retainIf: "the learner reaches the target items and answers them on their own",
        rejectIf: "the learner declines it, or the support does not change access",
      });
      plan.assessmentSupports.push(...safe);
    }
    if (safe.length < wanted.filter((s) => !declinedSupports.has(s)).length) plan.uncertainty.push("assessment_conditions_unchanged");
  }

  // ---- 3. Reviewed relations → explicit bridges ----
  const hypothesisFor = (r: CrossDomainRelation) =>
    (input.hypotheses ?? []).find((h) => h.relationId === r.id && h.targetSkillId === target.skillId);
  for (const r of input.relations) {
    if (r.target.skillId !== target.skillId) continue;
    const decide = (decision: ConsideredDecision) => plan.considered.push({ relationId: r.id, decision });
    if (r.review.status !== "reviewed" || !r.review.reviewer) { decide("not_reviewed"); continue; }
    if (!relationIsServable(r, now)) { decide(r.bridge ? "expired_review" : "bridge_copy_missing"); continue; }
    if (declinedRelations.has(r.id)) { decide("declined"); continue; }
    const h = hypothesisFor(r);
    if (h?.status === "rejected") { decide("rejected_by_target_evidence"); continue; }
    const src = projection.skills[r.source.skillId];
    const req = r.applicability.sourceRequirement;
    const fresh = src?.lastObservedAt && new Date(src.lastObservedAt).getTime() >= now.getTime() - req.maxAgeDays * DAY;
    if (!src || src.status === "insufficient") { decide("source_evidence_insufficient"); plan.uncertainty.push("source_evidence_weak_check_in_target"); continue; }
    if (src.status === "stale" || !fresh) { decide("source_evidence_stale"); plan.uncertainty.push("source_evidence_weak_check_in_target"); continue; }
    if (src.status === "mixed") { decide("source_evidence_conflicting"); plan.uncertainty.push("source_evidence_weak_check_in_target"); continue; }
    if (src.independentCorrect < req.minIndependentCorrect) { decide("source_evidence_insufficient"); plan.uncertainty.push("source_evidence_weak_check_in_target"); continue; }
    const supports = r.supports.filter(
      (s): s is SupportKey => s in SUPPORT_CATALOG && !declinedSupports.has(s) && supportPreservesConstructs(s, input.targetConstructs),
    );
    plan.actions.push({
      kind: BRIDGE_KIND[r.kind] ?? "strategy_bridge",
      relationId: r.id,
      relationVersion: r.version,
      sourceEvidenceIds: [...src.evidenceIds],
      supports,
      bridge: r.bridge
        ? { title: r.bridge.title, learnerCue: r.bridge.learnerCue, modelChunks: [...r.bridge.modelChunks], ...(r.bridge.tool ? { tool: r.bridge.tool } : {}) }
        : null,
      provisional: h?.status !== "supported_provisional",
      targetCheck: r.targetCheck.description,
      retainIf: "fresh independent target evidence after the bridge",
      rejectIf: "repeated independent target failures with the bridge, or the learner/adult declines it",
    });
    for (const s of supports) if (!plan.assessmentSupports.includes(s)) plan.assessmentSupports.push(s);
    decide("applied");
  }
  plan.uncertainty = [...new Set(plan.uncertainty)];
  plan.assessmentSupports = [...new Set(plan.assessmentSupports)];
  return plan;
}
