import type { SkillGraph } from "./types.js";

/**
 * Whether a graph's content may be SERVED to learners or offered as a
 * mapping candidate. DRAFT graphs (the K12-2 universe expansions, and any
 * future unreviewed authoring wave) stay visible to authoring and coverage
 * tooling through SEED_GRAPHS, but must never enter lesson selection or
 * objective-mapping candidate generation: the K12-2 merge proved they
 * otherwise displace production picks (learning-svc coverage-matrix
 * regression; family-svc BX06 fragments mapping to unreviewed skills).
 *
 * Deliberately a status check, NOT `isGraphProductionReady` (non-draft +
 * attestation): several long-serving graphs are unattested, so the
 * stricter predicate would silently drop baseline serving content. Moving
 * serving to the attestation-backed predicate is a deliberate future
 * decision that must come with its own baseline refresh.
 *
 * Lives outside `index.ts` so the client entry can offer it without the
 * seed registry (BK-F1).
 */
export function isServableGraph(graph: SkillGraph): boolean {
  return graph.status !== "draft";
}
