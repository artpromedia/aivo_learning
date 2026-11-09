/**
 * K12-5: every tutor lists its PRE_K-labelled packs FIRST in
 * `defaultContentPackRefs` so a PreK learner resolves them ahead of the K-2
 * fallback. Those packs must never become the default for a learner who is
 * not known to be PreK — the K-2 pack (which covers PreK) keeps leading for
 * everyone else, exactly as before the PreK packs shipped.
 */
import type { ContentPack } from "@aivo/content-pack";
import { normalizeExtendedGradeBand } from "@aivo/scoring";

/** True when `band` names PreK in any spelling the platform accepts. */
export function isPreKBand(band: string | null | undefined): boolean {
  return normalizeExtendedGradeBand(band ?? null) === "PRE_K";
}

/**
 * The tutor's default server-held pack for a learner: the first pack whose
 * PreK-ness matches the learner's (refs order otherwise preserved), falling
 * back to the first pack when no such pack exists.
 */
export function pickDefaultPackForBand<T extends Pick<ContentPack, "gradeBand">>(
  packs: readonly T[],
  learnerBand: string | null | undefined,
): T | undefined {
  const learnerIsPreK = isPreKBand(learnerBand);
  return packs.find((pack) => isPreKBand(pack.gradeBand) === learnerIsPreK) ?? packs[0];
}
