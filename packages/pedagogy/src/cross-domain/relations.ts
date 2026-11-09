/**
 * cross-domain-relation/v1 — the typed, reviewed relation model between
 * canonical skills of DIFFERENT subjects.
 *
 * The catalogue's `prerequisites` list means "must be mastered before" and
 * stays exactly that (the 2026-11 audit resolved 5,748 such edges, zero of
 * them cross-subject). Every other kind of cross-domain usefulness is a
 * DIFFERENT relation with its own semantics and is modeled here:
 *
 *   conceptual_prerequisite  a genuine dependency (advisory to the target's
 *                            own prerequisite authority; obeys the DAG);
 *   co_requisite             taught together, each with its own evidence;
 *   representation_bridge    a table/graph/diagram/symbol convention reused,
 *                            with a target-specific meaning check;
 *   vocabulary_relation      a reviewed connection OR difference between a
 *                            word's meanings in two domains;
 *   reasoning_strategy       a taught procedure (e.g. point-to-the-proof)
 *                            offered as a candidate support in the target;
 *   language_access          a reading/language demand fact that changes
 *                            presentation, never the target concept;
 *   coordinated_goal         two goals deliberately taught in one activity.
 *
 * Invariants the type and the validator both enforce:
 *   - `creditPolicy` is the literal "none": no relation of any kind moves
 *     target mastery. Only fresh target evidence does;
 *   - only `conceptual_prerequisite` may be `blocking`, and even then the
 *     cross-domain planner never blocks — it reports, the target's own
 *     prerequisite authority decides;
 *   - a relation is servable only when `review.status === "reviewed"` with a
 *     real reviewer record. Nothing here fabricates a review.
 */

export const CROSS_DOMAIN_RELATION_SCHEMA = "cross-domain-relation/v1" as const;

export const CROSS_DOMAIN_RELATION_KINDS = [
  "conceptual_prerequisite",
  "co_requisite",
  "representation_bridge",
  "vocabulary_relation",
  "reasoning_strategy",
  "language_access",
  "coordinated_goal",
] as const;
export type CrossDomainRelationKind = (typeof CROSS_DOMAIN_RELATION_KINDS)[number];

/** Kinds that carry a learner-facing bridge (a short model before the target task). */
export const BRIDGING_RELATION_KINDS: readonly CrossDomainRelationKind[] = [
  "conceptual_prerequisite",
  "representation_bridge",
  "vocabulary_relation",
  "reasoning_strategy",
];

export const RELATION_REVIEW_STATUSES = ["proposed", "reviewed", "retired"] as const;
export type RelationReviewStatus = (typeof RELATION_REVIEW_STATUSES)[number];

/** What source evidence must show before the relation may be offered. */
export interface SourceEvidenceRequirement {
  /** Independent correct observations on the source skill (policy-configured, reported). */
  minIndependentCorrect: number;
  /** Source evidence older than this is stale for this relation. */
  maxAgeDays: number;
}

export interface CrossDomainRelation {
  schema: typeof CROSS_DOMAIN_RELATION_SCHEMA;
  /** Stable id, e.g. "XD-ELA-SCI-002". */
  id: string;
  version: number;
  kind: CrossDomainRelationKind;
  /** Canonical catalogue ids (dotted lowercase, `normalizeCurriculumSkillId`). */
  source: { skillId: string; subject: string };
  target: { skillId: string; subject: string };
  rationale: string;
  provenance: {
    origin: "evidence_package_proposal" | "curriculum_review" | "catalogue_prerequisite";
    /** Where it came from (proposal id, review record, document). */
    reference: string;
    sourceCommit: string | null;
  };
  review: {
    status: RelationReviewStatus;
    /** Required for `reviewed`: a real decision. Never synthesized. */
    reviewer: { reviewerId: string; role: string; decidedAt: string; rubricVersion: string } | null;
    /** Date after which a reviewed relation must be re-reviewed before serving. */
    reviewBy: string | null;
  };
  /** When the relation applies, and when it explicitly does not. */
  applicability: {
    triggerEvidence: string;
    sourceRequirement: SourceEvidenceRequirement;
    exclusions: readonly string[];
  };
  /** The exact permitted change in the target lesson, in plain words. */
  permittedChange: string;
  /** Approved supports this relation may use (support-catalog keys or tool names). */
  supports: readonly string[];
  /** The fresh target-side check that decides whether the bridge helped. */
  targetCheck: { description: string; scoring: string };
  /** What must never be inferred from this relation. */
  forbiddenInference: string;
  creditPolicy: "none";
  blocking: boolean;
  /**
   * Reviewed learner-facing bridge copy. Required for a servable bridging
   * relation; absent on proposals (they are not authored yet).
   */
  bridge: { title: string; learnerCue: string; modelChunks: readonly string[]; tool?: BridgeTool } | null;
}

/**
 * A subject-specific bridge tool: a short, unscored try-it of the reused
 * routine IN THE TARGET SUBJECT'S OWN TERMS, right after the bridge model.
 * Reviewed content like the rest of the bridge; never an assessment item
 * (the target lesson's own items stay the evidence).
 *
 *   evidence_highlighter  tap the sentences that support a claim
 *                         (reading → a science or history explanation);
 *   given_unknown_sorter  sort statements into what we know / what is asked
 *                         / not needed (reading → a math word problem);
 *   observation_table     pick the recorded observation that supports a
 *                         claim, with a table aligned to the target's own
 *                         variables and units (reading/math → science data).
 */
export type BridgeTool =
  | { kind: "evidence_highlighter"; instruction: string; claim: string; sentences: readonly string[]; supportingIndexes: readonly number[]; explanation: string }
  | {
      kind: "given_unknown_sorter";
      instruction: string;
      statements: ReadonlyArray<{ text: string; role: "given" | "asked" | "extra" }>;
      explanation: string;
    }
  | {
      kind: "observation_table";
      instruction: string;
      claim: string;
      columns: readonly string[];
      rows: ReadonlyArray<readonly string[]>;
      supportingRowIndex: number;
      explanation: string;
    };

export const BRIDGE_TOOL_KINDS = ["evidence_highlighter", "given_unknown_sorter", "observation_table"] as const;

/** Structural problems with a bridge tool (empty means valid). */
export function bridgeToolIssues(tool: BridgeTool): string[] {
  const issues: string[] = [];
  if (!(BRIDGE_TOOL_KINDS as readonly string[]).includes(tool.kind)) return [`unknown tool kind ${String((tool as { kind: unknown }).kind)}`];
  if (!tool.instruction?.trim() || !tool.explanation?.trim()) issues.push("tool needs an instruction and an explanation");
  if (tool.kind === "evidence_highlighter") {
    if (tool.sentences.length < 2 || tool.sentences.length > 8) issues.push("highlighter needs 2–8 sentences");
    if (!tool.supportingIndexes.length || tool.supportingIndexes.some((i) => !Number.isInteger(i) || i < 0 || i >= tool.sentences.length)) issues.push("supporting sentences must exist");
    if (tool.supportingIndexes.length === tool.sentences.length) issues.push("at least one sentence must not support the claim");
  } else if (tool.kind === "given_unknown_sorter") {
    const roles = tool.statements.map((x) => x.role);
    if (tool.statements.length < 2 || tool.statements.length > 8) issues.push("sorter needs 2–8 statements");
    if (!roles.includes("given") || !roles.includes("asked")) issues.push("sorter needs at least one given and one asked statement");
  } else {
    if (tool.columns.length < 2 || tool.rows.length < 2) issues.push("table needs at least 2 columns and 2 rows");
    if (tool.rows.some((r) => r.length !== tool.columns.length)) issues.push("every row needs one cell per column");
    if (!Number.isInteger(tool.supportingRowIndex) || tool.supportingRowIndex < 0 || tool.supportingRowIndex >= tool.rows.length) issues.push("supporting row must exist");
  }
  return issues;
}

/** True when the relation may be considered by the planner at `now`. */
export function relationIsServable(relation: CrossDomainRelation, now: Date): boolean {
  if (relation.review.status !== "reviewed" || !relation.review.reviewer) return false;
  if (relation.review.reviewBy && new Date(relation.review.reviewBy).getTime() < now.getTime()) return false;
  if (BRIDGING_RELATION_KINDS.includes(relation.kind) && !relation.bridge) return false;
  return true;
}

/** Deterministic digest of a relation set (FNV-1a, hex). Not a security hash. */
export function relationsDigest(relations: readonly CrossDomainRelation[]): string {
  const text = JSON.stringify(
    [...relations].map((r) => [r.id, r.version, r.review.status, r.review.reviewBy]).sort((a, b) => String(a[0]).localeCompare(String(b[0]))),
  );
  let h = 0x811c9dc5;
  for (let i = 0; i < text.length; i++) h = Math.imul(h ^ text.charCodeAt(i), 0x01000193) >>> 0;
  return h.toString(16).padStart(8, "0");
}
