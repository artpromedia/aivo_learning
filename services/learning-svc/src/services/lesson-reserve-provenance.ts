/**
 * Generated-lesson reserve: the adult provenance label of a lesson that was
 * prepared ahead. Teacher, parent and admin lesson-detail surfaces show the
 * content source from the session's stored provenance; a reserve lesson adds
 * "Prepared ahead (generated)" with the date it was generated. Never on a
 * learner surface (a reserve lesson renders exactly like a fresh one).
 * Kept dependency-free so read models can import it without the reserve's
 * database code.
 */
export const RESERVE_PROVENANCE_LABEL = "Prepared ahead (generated)" as const;

export interface ReserveProvenance {
  origin: "reserve_generation";
  label: typeof RESERVE_PROVENANCE_LABEL;
  /** ISO time the served lesson was generated (ahead of the day it was served). */
  generatedAt: string | null;
}

/** `{ contentProvenance }` for a reserve-served session; `{}` for every other source. */
export function reserveProvenanceOf(qualityGateResult: unknown): { contentProvenance?: ReserveProvenance } {
  const receipt = (qualityGateResult as { servingReceipt?: { origin?: unknown; contentGeneratedAt?: unknown } } | null)?.servingReceipt;
  if (!receipt || receipt.origin !== "reserve_generation") return {};
  return {
    contentProvenance: {
      origin: "reserve_generation",
      label: RESERVE_PROVENANCE_LABEL,
      generatedAt: typeof receipt.contentGeneratedAt === "string" ? receipt.contentGeneratedAt : null,
    },
  };
}
