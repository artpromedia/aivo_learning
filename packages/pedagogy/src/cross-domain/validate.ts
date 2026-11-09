/**
 * cross-domain-relation/v1 catalogue validation.
 *
 * Pure. The caller passes the canonical skill catalogue (id, subject,
 * prerequisites) so this package does not load curriculum data itself.
 * Every issue is returned; nothing short-circuits.
 */
import {
  bridgeToolIssues,
  BRIDGING_RELATION_KINDS,
  CROSS_DOMAIN_RELATION_KINDS,
  CROSS_DOMAIN_RELATION_SCHEMA,
  RELATION_REVIEW_STATUSES,
  type CrossDomainRelation,
} from "./relations.js";

export interface CatalogueSkillRef {
  id: string;
  subject: string;
  prerequisites?: readonly string[];
}

export interface RelationIssue {
  relationId: string;
  code:
    | "schema"
    | "unknown_kind"
    | "duplicate_id"
    | "unknown_source_skill"
    | "unknown_target_skill"
    | "subject_mismatch"
    | "not_cross_domain"
    | "credit_not_none"
    | "soft_relation_blocks"
    | "review_without_reviewer"
    | "reviewed_without_bridge"
    | "missing_target_check"
    | "invalid_source_requirement"
    | "invalid_bridge_tool"
    | "prerequisite_cycle";
  message: string;
}

/** Find one cycle in a directed graph (target → prerequisite), or null. */
function findCycle(edges: Map<string, Set<string>>): string[] | null {
  const WHITE = 0, GREY = 1, BLACK = 2;
  const color = new Map<string, number>();
  const stack: string[] = [];
  const visit = (node: string): string[] | null => {
    color.set(node, GREY);
    stack.push(node);
    for (const next of edges.get(node) ?? []) {
      const c = color.get(next) ?? WHITE;
      if (c === GREY) return [...stack.slice(stack.indexOf(next)), next];
      if (c === WHITE) {
        const found = visit(next);
        if (found) return found;
      }
    }
    stack.pop();
    color.set(node, BLACK);
    return null;
  };
  for (const node of edges.keys()) {
    if ((color.get(node) ?? WHITE) === WHITE) {
      const found = visit(node);
      if (found) return found;
    }
  }
  return null;
}

export function validateRelationCatalogue(
  relations: readonly CrossDomainRelation[],
  catalogue: readonly CatalogueSkillRef[],
): { ok: boolean; issues: RelationIssue[] } {
  const issues: RelationIssue[] = [];
  const skills = new Map(catalogue.map((s) => [s.id, s]));
  const seen = new Set<string>();

  for (const r of relations) {
    const add = (code: RelationIssue["code"], message: string) => issues.push({ relationId: r.id, code, message });
    if (r.schema !== CROSS_DOMAIN_RELATION_SCHEMA || !r.id || !(r.version >= 1)) add("schema", "relation needs schema, id and version");
    if (!(CROSS_DOMAIN_RELATION_KINDS as readonly string[]).includes(r.kind)) add("unknown_kind", `kind ${r.kind}`);
    if (!(RELATION_REVIEW_STATUSES as readonly string[]).includes(r.review?.status)) add("schema", "unknown review status");
    if (seen.has(r.id)) add("duplicate_id", `id ${r.id} appears twice`);
    seen.add(r.id);

    const source = skills.get(r.source.skillId);
    const target = skills.get(r.target.skillId);
    if (!source) add("unknown_source_skill", `${r.source.skillId} is not a catalogue skill`);
    if (!target) add("unknown_target_skill", `${r.target.skillId} is not a catalogue skill`);
    if (source && source.subject !== r.source.subject) add("subject_mismatch", `source subject ${r.source.subject} ≠ catalogue ${source.subject}`);
    if (target && target.subject !== r.target.subject) add("subject_mismatch", `target subject ${r.target.subject} ≠ catalogue ${target.subject}`);
    if (r.source.subject === r.target.subject) add("not_cross_domain", "same-subject relations belong in the catalogue's own prerequisites");

    if ((r as { creditPolicy: string }).creditPolicy !== "none") add("credit_not_none", "no cross-domain relation may credit target mastery");
    if (r.blocking && r.kind !== "conceptual_prerequisite") add("soft_relation_blocks", `${r.kind} can never block target eligibility`);
    if (r.review.status === "reviewed") {
      const rv = r.review.reviewer;
      if (!rv || !rv.reviewerId || !rv.role || !rv.decidedAt || !rv.rubricVersion) {
        add("review_without_reviewer", "a reviewed relation needs a real reviewer decision record");
      }
      if (BRIDGING_RELATION_KINDS.includes(r.kind) && (!r.bridge || !r.bridge.learnerCue || r.bridge.modelChunks.length === 0)) {
        add("reviewed_without_bridge", "a reviewed bridging relation needs reviewed bridge copy");
      }
    }
    if (r.bridge?.tool) for (const msg of bridgeToolIssues(r.bridge.tool)) add("invalid_bridge_tool", msg);
    if (!r.targetCheck?.description || !r.targetCheck?.scoring) add("missing_target_check", "every relation names its fresh target-side check");
    const req = r.applicability?.sourceRequirement;
    if (!req || !(req.minIndependentCorrect >= 1) || !(req.maxAgeDays > 0)) add("invalid_source_requirement", "source requirement needs ≥1 independent observation and a positive window");
  }

  // Conceptual prerequisites must keep the combined prerequisite graph acyclic.
  const graph = new Map<string, Set<string>>();
  const edge = (from: string, to: string) => {
    if (!graph.has(from)) graph.set(from, new Set());
    graph.get(from)!.add(to);
  };
  for (const s of catalogue) for (const p of s.prerequisites ?? []) edge(s.id, p);
  const hard = relations.filter((r) => r.kind === "conceptual_prerequisite" && r.review.status !== "retired");
  for (const r of hard) edge(r.target.skillId, r.source.skillId);
  if (hard.length > 0) {
    const cycle = findCycle(graph);
    if (cycle) {
      const involved = hard.filter((r) => cycle.includes(r.target.skillId) && cycle.includes(r.source.skillId));
      for (const r of involved.length ? involved : hard) {
        issues.push({ relationId: r.id, code: "prerequisite_cycle", message: `prerequisite cycle: ${cycle.join(" → ")}` });
      }
    }
  }
  return { ok: issues.length === 0, issues };
}
