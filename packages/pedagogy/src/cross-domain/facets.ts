/**
 * artifact-facet-receipt/v1 — one learner artifact, several explicitly bound
 * rubric facets, no copied or duplicated credit.
 *
 * An integrated project (read a timetable, calculate the trip, explain the
 * motion, map the route, write it up) can produce ONE artifact. Each
 * attached objective is evidenced only by its own facet claim: its own
 * subject, skill, construct, rubric version and scorer. Binding rules:
 *
 *   - dedup on `<artifactId>:<facetId>` — a retry/replay changes nothing;
 *   - one artifact cannot carry two claims on the same (skill, construct):
 *     that would be the same observation counted twice;
 *   - `not_assessed` facets bind for provenance but never count as evidence;
 *   - a facet's independence is its own; AAC/oral delivery is recorded as
 *     the response method, not upgraded or downgraded;
 *   - unit status is per goal. Completing the project never implies every
 *     attached goal is met.
 */

export const ARTIFACT_FACET_RECEIPT_SCHEMA = "artifact-facet-receipt/v1" as const;

export interface ArtifactFacetClaim {
  artifactId: string;
  /** Stable facet id within the artifact's rubric binding, e.g. "science.claim-evidence". */
  facetId: string;
  subject: string;
  skillId: string;
  construct: string;
  rubricVersion: string;
  scorer: { kind: "rubric_human" | "rubric_auto"; id: string };
  rating: "met" | "partially_met" | "not_met" | "not_assessed";
  independence: "independent" | "guided" | "supported";
  responseMethod: string;
  at: string;
}

export interface ArtifactFacetReceipt extends ArtifactFacetClaim {
  schema: typeof ARTIFACT_FACET_RECEIPT_SCHEMA;
  receiptKey: string;
  /** True when the receipt is valid evidence for its own construct. */
  countsAsEvidence: boolean;
}

export interface BindResult {
  receipts: ArtifactFacetReceipt[];
  /** Claims whose receipt already existed (replays) — no new credit. */
  duplicates: string[];
  /** Claims refused, with the reason. */
  rejected: Array<{ facetId: string; reason: "same_construct_twice" | "missing_rubric" }>;
}

export function bindArtifactFacets(existing: readonly ArtifactFacetReceipt[], claims: readonly ArtifactFacetClaim[]): BindResult {
  const receipts = [...existing];
  const keys = new Set(existing.map((r) => r.receiptKey));
  const constructKeys = new Set(existing.map((r) => `${r.artifactId}|${r.skillId}|${r.construct}`));
  const duplicates: string[] = [];
  const rejected: BindResult["rejected"] = [];
  for (const c of claims) {
    const receiptKey = `${c.artifactId}:${c.facetId}`;
    if (keys.has(receiptKey)) {
      duplicates.push(receiptKey);
      continue;
    }
    if (!c.rubricVersion || !c.scorer?.id) {
      rejected.push({ facetId: c.facetId, reason: "missing_rubric" });
      continue;
    }
    const ck = `${c.artifactId}|${c.skillId}|${c.construct}`;
    if (constructKeys.has(ck)) {
      rejected.push({ facetId: c.facetId, reason: "same_construct_twice" });
      continue;
    }
    keys.add(receiptKey);
    constructKeys.add(ck);
    receipts.push({ ...c, schema: ARTIFACT_FACET_RECEIPT_SCHEMA, receiptKey, countsAsEvidence: c.rating !== "not_assessed" });
  }
  return { receipts, duplicates, rejected };
}

export type UnitGoalStatus = "met_independently" | "met_with_support" | "partially_met" | "not_yet" | "not_assessed";

/** Per-goal status for a coordinated unit — an honest distribution, never one badge. */
export function unitGoalStatuses(
  goals: ReadonlyArray<{ goalId: string; skillId: string; construct: string }>,
  receipts: readonly ArtifactFacetReceipt[],
): Array<{ goalId: string; status: UnitGoalStatus; receiptKeys: string[] }> {
  return goals.map((g) => {
    const mine = receipts.filter((r) => r.skillId === g.skillId && r.construct === g.construct && r.countsAsEvidence);
    const keys = mine.map((r) => r.receiptKey);
    if (mine.length === 0) return { goalId: g.goalId, status: "not_assessed", receiptKeys: [] };
    if (mine.some((r) => r.rating === "met" && r.independence === "independent")) return { goalId: g.goalId, status: "met_independently", receiptKeys: keys };
    if (mine.some((r) => r.rating === "met")) return { goalId: g.goalId, status: "met_with_support", receiptKeys: keys };
    if (mine.some((r) => r.rating === "partially_met")) return { goalId: g.goalId, status: "partially_met", receiptKeys: keys };
    return { goalId: g.goalId, status: "not_yet", receiptKeys: keys };
  });
}
