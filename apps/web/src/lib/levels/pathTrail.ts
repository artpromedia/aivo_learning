import { levelBandIndex, normalizeLevelBand } from "@aivo/learner-ui/level-vocabulary";

export type PathNodeState = "earlier" | "current" | "next";

export interface PathNode {
  band: string;
  state: PathNodeState;
}

/**
 * FX02 path map: the trail from the learner's first band to the enrolled
 * grade, one node per band. Bands below the delivery level are earlier (a
 * placement position, never a mastery claim: skill mastery is a server
 * decision per skill), the
 * delivery band is current, the rest up to grade are next. Built only from
 * the server's bands; an unknown delivery level yields an empty trail rather
 * than a guessed position.
 */
export function buildPathTrail(deliveryBand: string | null | undefined, gradeBand: string | null | undefined): PathNode[] {
  const level = normalizeLevelBand(deliveryBand);
  const levelIdx = levelBandIndex(level);
  if (level === null || levelIdx === null) return [];
  const grade = normalizeLevelBand(gradeBand);
  const gradeIdx = levelBandIndex(grade);
  const endIdx = gradeIdx !== null && gradeIdx > levelIdx ? gradeIdx : levelIdx;
  const startIdx = Math.max(-1, Math.min(levelIdx, endIdx) - 2);
  const nodes: PathNode[] = [];
  for (let i = startIdx; i <= endIdx; i += 1) {
    nodes.push({ band: i === -1 ? "PreK" : i === 0 ? "K" : String(i), state: i < levelIdx ? "earlier" : i === levelIdx ? "current" : "next" });
  }
  return nodes;
}
