import { stableStringify } from "@aivo/aivo-intelligence-contracts";

/** Field paths only; reported facts are never elevated into approved state. */
export function profileUpdateProposal(
  governing: any | null,
  next: any,
  evidenceIds: string[],
) {
  const affectedFields: string[] = [];
  function compare(before: any, after: any, field: string) {
    if (stableStringify(before ?? null) === stableStringify(after ?? null))
      return;
    if (
      after &&
      before &&
      typeof after === "object" &&
      typeof before === "object" &&
      !Array.isArray(after) &&
      !Array.isArray(before)
    ) {
      for (const key of new Set([
        ...Object.keys(before),
        ...Object.keys(after),
      ])) {
        if (key !== "proposedUpdate")
          compare(before[key], after[key], `${field}.${key}`);
      }
    } else affectedFields.push(field);
  }
  for (const field of [
    "academicPlacements",
    "accessProfile",
    "cognitiveProfile",
    "accommodations",
    "prerequisiteGaps",
    "synthesisProfile",
  ]) {
    compare(governing?.[field], next[field], field);
  }
  return {
    version: "profile-update-proposal/1",
    basedOnRevisionId: governing?.id ?? null,
    affectedFields: affectedFields.sort(),
    evidenceIds: [...new Set(evidenceIds)].sort(),
    requiresReview: true,
  };
}
