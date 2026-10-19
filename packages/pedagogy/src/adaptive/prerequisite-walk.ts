/**
 * Bounded, evidence-driven prerequisite walk (Child-Profile Adaptive
 * Teaching pack, Oct 2026 — finding A05, prompt B3, journey J3).
 *
 * The sequencer used to treat a prerequisite as satisfied when it sat below
 * the delivery-band floor, and a referenced node missing from the graph as
 * satisfied too; the planner then bridged at most two DIRECT prerequisites.
 * A reported "science around grade 5" could therefore mask a much earlier
 * missing building block. This module replaces that assumption with a walk:
 *
 *   - it traverses the target's actual prerequisite ANCESTORS, drilling
 *     deeper only on evidence of need (a recorded gap), never on a grade
 *     label alone;
 *   - a prerequisite below the reported band WITHOUT evidence is
 *     `assumed_provisional` — usable as a starting hypothesis, never
 *     recorded as mastered, and overturned by the first contrary evidence;
 *   - a referenced node missing from the graph is `unresolved_reference`
 *     (a coverage problem to surface), never an implicit pass;
 *   - cycles are detected and reported, never followed;
 *   - depth, nodes visited, diagnostic probes and sessions are bounded by an
 *     explicit, versioned policy, and the consumed budget carries across
 *     sessions so a restart cannot reset it.
 *
 * Output is an ordered frontier — established gaps to TEACH, foundations
 * first, then unknown prerequisites to DIAGNOSE (probe), nearest the target
 * and in-band first — each with its return path to the target, so the
 * lesson teaches the smallest useful missing prerequisite, checks it, and
 * climbs back. Only a short prefix is bridged inside one lesson; the rest
 * persists as a multi-session foundation plan.
 *
 * Pure and deterministic: no I/O, no clock. The caller loads graph and
 * evidence; this module only decides.
 */

export const PREREQUISITE_WALK_VERSION = "prerequisite-walk/1" as const;

/** The minimum a graph node must carry for the walk. */
export interface PrerequisiteGraphNode {
  id: string;
  title: string;
  gradeBand: string;
  prerequisites: readonly string[];
  standardCode?: string | null;
}

/**
 * Concept-specific evidence for ONE skill, already classified by the
 * caller's canonical evidence state. Distinct states are never collapsed:
 * "supported_only" is not "met", "stale" is not "met", "unknown" is not
 * "gap".
 */
export type PrerequisiteEvidenceStatus =
  /** Fresh, sufficient, independent evidence at or above the threshold. */
  | "met"
  /** Credible evidence the learner lacks it (failed independent check, regression, prerequisite_gap outcome). */
  | "gap"
  /** Succeeded only with teaching support — not independent. */
  | "supported_only"
  /** Evidence older than the freshness horizon. */
  | "stale"
  /** Recent results disagree (e.g. a later miss after an earlier pass). */
  | "conflicting"
  /** No relevant evidence on file. */
  | "unknown";

export type WalkNodeClassification =
  | "met"
  | "gap"
  /** Needs a short diagnostic check before teaching or skipping. */
  | "probe"
  /** Below the reported band, no evidence: a provisional assumption only. */
  | "assumed_provisional"
  | "unresolved_reference"
  | "cycle"
  /** Not examined because a policy bound was reached. */
  | "budget_skipped";

export interface PrerequisiteWalkPolicy {
  version: string;
  /** Maximum ancestor depth below the target (target = depth 0). */
  maxDepth: number;
  /** Maximum distinct nodes examined in one walk. */
  maxNodesVisited: number;
  /** Frontier items bridged INSIDE one lesson; the rest persist for later sessions. */
  maxInLessonBridge: number;
  /** Diagnostic probes allowed across the whole walk (all sessions). */
  maxProbesTotal: number;
  /** Sessions the walk may consume before an adult review is recommended. */
  maxSessionsBeforeAdultReview: number;
}

/**
 * Engineering defaults, NOT tuned to any test and NOT yet approved by the
 * educational-measurement owner (same governance as PROGRESSION_POLICY).
 */
export const PREREQUISITE_WALK_POLICY: PrerequisiteWalkPolicy = Object.freeze({
  version: "prerequisite-walk-policy/1",
  maxDepth: 6,
  maxNodesVisited: 40,
  maxInLessonBridge: 2,
  maxProbesTotal: 8,
  maxSessionsBeforeAdultReview: 6,
});

/** The persisted, restart-safe part of a previous walk for the same target. */
export interface PriorWalkState {
  targetSkillId: string;
  /** Probes already spent across earlier sessions. */
  probesUsed: number;
  /** Sessions already spent on this walk. */
  sessionsUsed: number;
}

export interface PrerequisiteWalkInput {
  targetSkillId: string;
  /** Node lookup across every graph the subject spans. */
  graph: ReadonlyMap<string, PrerequisiteGraphNode>;
  /** Classified evidence per skill id; absent = "unknown". */
  evidence: ReadonlyMap<string, PrerequisiteEvidenceStatus>;
  /**
   * Band index of the reported delivery floor (e.g. 5 for "science around
   * grade 5") and the band-index function. Below-floor nodes without
   * evidence become `assumed_provisional`. Omit for no reported band.
   */
  reportedFloorIndex?: number | null;
  bandIndexOf?: (band: string) => number | null;
  /**
   * Whether the TARGET itself shows evidence of need (failed check on the
   * target, or no independent evidence after instruction). When true the
   * walk diagnoses the target's direct prerequisites even without a
   * recorded gap on them.
   */
  targetNeedsDiagnosis?: boolean;
  policy?: PrerequisiteWalkPolicy;
  prior?: PriorWalkState | null;
}

export interface WalkNode {
  skillId: string;
  title: string | null;
  gradeBand: string | null;
  standardCode: string | null;
  depth: number;
  /** Nodes (closer to the target) that require this one. */
  requiredBy: string[];
  evidence: PrerequisiteEvidenceStatus | null;
  classification: WalkNodeClassification;
  /** Sits below the reported band floor (a hypothesis, never evidence). */
  belowReportedBand: boolean;
}

export interface FrontierItem {
  skillId: string;
  title: string;
  gradeBand: string;
  standardCode: string | null;
  action: "probe" | "teach";
  depth: number;
  /** This node → … → target: the climb back after it is resolved. */
  returnPath: string[];
}

export type PrerequisiteWalkStatus =
  /** No gap and nothing to diagnose: teach the target. */
  | "clear"
  /** Probe-first: unknown prerequisites need a short check. */
  | "diagnose"
  /** A missing prerequisite is established: teach it, check, return. */
  | "teach_prerequisite"
  /** The only open items are references the graph cannot resolve. */
  | "unresolved"
  /** Bounds reached: pause and recommend authorized adult help. */
  | "adult_review_recommended";

export interface PrerequisiteWalkResult {
  walkVersion: typeof PREREQUISITE_WALK_VERSION;
  policyVersion: string;
  targetSkillId: string;
  targetFound: boolean;
  status: PrerequisiteWalkStatus;
  nodes: WalkNode[];
  /** Ordered: teach items foundations-first, then probes nearest the target first. */
  frontier: FrontierItem[];
  /** The prefix of the frontier bridged inside THIS lesson. */
  inLessonBridge: FrontierItem[];
  unresolvedReferences: Array<{ skillId: string; requiredBy: string }>;
  cyclesDetected: string[][];
  visited: string[];
  budget: {
    maxDepth: number;
    maxNodesVisited: number;
    nodesVisited: number;
    depthReached: number;
    probesUsed: number;
    probesRemaining: number;
    sessionsUsed: number;
    exhausted: boolean;
  };
  /** Stable machine reason codes for the decision record. */
  reasonCodes: string[];
}

/** Evidence states that DRILL DOWN (evidence of need for deeper ancestors). */
const NEEDS_DESCENT: ReadonlySet<PrerequisiteEvidenceStatus> = new Set(["gap"]);
/** Evidence states that require a check before teaching or skipping. */
const NEEDS_PROBE: ReadonlySet<PrerequisiteEvidenceStatus> = new Set([
  "unknown",
  "stale",
  "conflicting",
  "supported_only",
]);

export function walkPrerequisites(input: PrerequisiteWalkInput): PrerequisiteWalkResult {
  const policy = input.policy ?? PREREQUISITE_WALK_POLICY;
  const prior = input.prior && input.prior.targetSkillId === input.targetSkillId ? input.prior : null;
  const probesAlreadyUsed = prior?.probesUsed ?? 0;
  const sessionsUsed = prior?.sessionsUsed ?? 0;
  const floor = input.reportedFloorIndex ?? null;
  const bandOf = input.bandIndexOf ?? (() => null);

  const nodes = new Map<string, WalkNode>();
  const unresolvedReferences: Array<{ skillId: string; requiredBy: string }> = [];
  const cyclesDetected: string[][] = [];
  const reasonCodes = new Set<string>();
  /** Discovery parent of each node (for its return path). */
  const parentOf = new Map<string, string>();
  /** Teach items in post-order: a gap's own gaps come before it. */
  const teachOrder: string[] = [];
  let depthReached = 0;
  let budgetHit = false;

  const target = input.graph.get(input.targetSkillId) ?? null;
  if (!target) {
    reasonCodes.add("target-not-in-graph");
    return finish("unresolved");
  }

  const visit = (skillId: string, requiredBy: string, depth: number, path: readonly string[]): void => {
    // The active path is checked first: a cycle's entry node is already
    // recorded by the time the walk loops back to it.
    if (path.includes(skillId)) {
      cyclesDetected.push([...path.slice(path.indexOf(skillId)), skillId]);
      reasonCodes.add("cycle-detected");
      return;
    }
    const existing = nodes.get(skillId);
    if (existing) {
      if (!existing.requiredBy.includes(requiredBy)) existing.requiredBy.push(requiredBy);
      return;
    }
    if (depth > policy.maxDepth || nodes.size >= policy.maxNodesVisited) {
      budgetHit = true;
      reasonCodes.add(depth > policy.maxDepth ? "max-depth-reached" : "max-nodes-reached");
      nodes.set(skillId, blankNode(skillId, depth, requiredBy, "budget_skipped"));
      parentOf.set(skillId, requiredBy);
      return;
    }
    depthReached = Math.max(depthReached, depth);
    const node = input.graph.get(skillId);
    parentOf.set(skillId, requiredBy);
    if (!node) {
      unresolvedReferences.push({ skillId, requiredBy });
      reasonCodes.add("unresolved-reference");
      nodes.set(skillId, blankNode(skillId, depth, requiredBy, "unresolved_reference"));
      return;
    }

    // visit() is only reached on evidence of need (a gap above, or a target
    // that needs diagnosis), so a below-band node here is CHECKED, not
    // assumed: the reported band only lowers its probe priority.
    const evidence = input.evidence.get(skillId) ?? "unknown";
    const belowFloor = isBelowFloor(node.gradeBand);
    let classification: WalkNodeClassification;
    if (evidence === "met") classification = "met";
    else if (NEEDS_DESCENT.has(evidence)) classification = "gap";
    else classification = "probe";
    if (belowFloor && classification !== "met") reasonCodes.add("below-band-node-examined-on-need");

    const walkNode: WalkNode = {
      skillId,
      title: node.title,
      gradeBand: node.gradeBand,
      standardCode: node.standardCode ?? null,
      depth,
      requiredBy: [requiredBy],
      evidence,
      classification,
      belowReportedBand: belowFloor,
    };
    nodes.set(skillId, walkNode);

    // Drill down ONLY on evidence of need. A probe's own prerequisites wait
    // for the probe's result; an assumed or met node is not descended.
    if (classification === "gap") {
      const nextPath = [...path, skillId];
      for (const pid of node.prerequisites) visit(pid, skillId, depth + 1, nextPath);
      teachOrder.push(skillId);
    }
  };

  function isBelowFloor(band: string): boolean {
    const idx = bandOf(band);
    return floor !== null && idx !== null && idx < floor;
  }

  const rootPath = [target.id];
  const targetEvidence = input.evidence.get(target.id) ?? "unknown";
  const diagnoseTarget = input.targetNeedsDiagnosis === true || targetEvidence === "gap";
  for (const pid of target.prerequisites) {
    if (diagnoseTarget) {
      visit(pid, target.id, 1, rootPath);
    } else {
      // Without evidence of need on the target, only RECORDED gaps among its
      // direct prerequisites are followed; everything else is noted, not probed.
      const ev = input.evidence.get(pid) ?? "unknown";
      if (!input.graph.has(pid)) visit(pid, target.id, 1, rootPath);
      else if (NEEDS_DESCENT.has(ev)) visit(pid, target.id, 1, rootPath);
      else if (!nodes.has(pid)) {
        const n = input.graph.get(pid)!;
        const belowFloor = isBelowFloor(n.gradeBand);
        const classification: WalkNodeClassification =
          ev === "met" ? "met" : ev === "unknown" && belowFloor ? "assumed_provisional" : "probe";
        // Not-yet-needed probes are recorded so adults see what is unknown,
        // but they only enter the frontier when the target shows need.
        nodes.set(pid, {
          skillId: pid,
          title: n.title,
          gradeBand: n.gradeBand,
          standardCode: n.standardCode ?? null,
          depth: 1,
          requiredBy: [target.id],
          evidence: ev,
          classification,
          belowReportedBand: belowFloor,
        });
        parentOf.set(pid, target.id);
        if (classification === "assumed_provisional") reasonCodes.add("below-band-assumed-provisional");
      }
    }
  }

  const returnPathOf = (skillId: string): string[] => {
    const path = [skillId];
    let cur = parentOf.get(skillId);
    const guard = new Set<string>([skillId]);
    while (cur && !guard.has(cur)) {
      path.push(cur);
      guard.add(cur);
      if (cur === target.id) break;
      cur = parentOf.get(cur);
    }
    if (path[path.length - 1] !== target.id) path.push(target.id);
    return path;
  };

  const probeBudget = Math.max(0, policy.maxProbesTotal - probesAlreadyUsed);
  const probeCandidates = [...nodes.values()]
    .filter((n) => n.classification === "probe" && (diagnoseTarget || n.depth > 1 || hasGapParent(n)))
    .sort(
      (a, b) =>
        a.depth - b.depth ||
        Number(a.belowReportedBand) - Number(b.belowReportedBand) ||
        a.skillId.localeCompare(b.skillId),
    );
  if (probeCandidates.length > probeBudget) {
    budgetHit = true;
    reasonCodes.add("probe-budget-exhausted");
  }
  const probes = probeCandidates.slice(0, probeBudget);

  const toItem = (n: WalkNode, action: FrontierItem["action"]): FrontierItem => ({
    skillId: n.skillId,
    title: n.title ?? n.skillId,
    gradeBand: n.gradeBand ?? "",
    standardCode: n.standardCode,
    action,
    depth: n.depth,
    returnPath: returnPathOf(n.skillId),
  });
  const frontier: FrontierItem[] = [
    ...teachOrder.map((id) => toItem(nodes.get(id)!, "teach")),
    ...probes.map((n) => toItem(n, "probe")),
  ];

  let status: PrerequisiteWalkStatus;
  if (sessionsUsed >= policy.maxSessionsBeforeAdultReview && frontier.length > 0) {
    reasonCodes.add("session-budget-exhausted");
    status = "adult_review_recommended";
  } else if (teachOrder.length > 0) status = "teach_prerequisite";
  else if (probes.length > 0) status = "diagnose";
  else if (budgetHit && probeCandidates.length > 0) status = "adult_review_recommended";
  else if (unresolvedReferences.length > 0) status = "unresolved";
  else status = "clear";

  return finish(status, frontier, probes.length);

  function hasGapParent(n: WalkNode): boolean {
    return n.requiredBy.some((r) => nodes.get(r)?.classification === "gap");
  }

  function finish(
    finalStatus: PrerequisiteWalkStatus,
    finalFrontier: FrontierItem[] = [],
    probesPlanned = 0,
  ): PrerequisiteWalkResult {
    const ordered = [...nodes.values()].sort((a, b) => a.depth - b.depth || a.skillId.localeCompare(b.skillId));
    return {
      walkVersion: PREREQUISITE_WALK_VERSION,
      policyVersion: policy.version,
      targetSkillId: input.targetSkillId,
      targetFound: target !== null,
      status: finalStatus,
      nodes: ordered,
      frontier: finalFrontier,
      inLessonBridge: finalFrontier.slice(0, policy.maxInLessonBridge),
      unresolvedReferences,
      cyclesDetected,
      visited: ordered.map((n) => n.skillId),
      budget: {
        maxDepth: policy.maxDepth,
        maxNodesVisited: policy.maxNodesVisited,
        nodesVisited: nodes.size,
        depthReached,
        probesUsed: probesAlreadyUsed,
        probesRemaining: Math.max(0, policy.maxProbesTotal - probesAlreadyUsed - probesPlanned),
        sessionsUsed,
        exhausted: budgetHit,
      },
      reasonCodes: [...reasonCodes].sort(),
    };
  }
}

function blankNode(
  skillId: string,
  depth: number,
  requiredBy: string,
  classification: WalkNodeClassification,
): WalkNode {
  return {
    skillId,
    title: null,
    gradeBand: null,
    standardCode: null,
    depth,
    requiredBy: [requiredBy],
    evidence: null,
    classification,
    belowReportedBand: false,
  };
}
