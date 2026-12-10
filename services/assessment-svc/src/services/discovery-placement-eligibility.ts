import type { DiscoveryHistoryEntry, DiscoveryIssue } from "./discovery-studio-scoring.js";

// A translated exercise can use provisional parameters for selection while
// awaiting local calibration. Its nonempty version label is not a release.
export function hasReviewedCalibration(version: unknown): boolean {
  return typeof version === "string" && version.trim().length > 0 &&
    !/^(?:uncalibrated|provisional|seed)(?:$|[-/:_])/i.test(version.trim());
}

export function isPlacementAnchor(issue: DiscoveryIssue): boolean {
  return issue.section !== "sel" && issue.evidenceScope === "reviewed" &&
    !issue.supportedRetest && !(issue.section === "ela.reading" && issue.activity.supports.includes("readPassage")) &&
    hasReviewedCalibration(issue.calibrationVersion);
}

// Runs may have been scored before the current checks. Preserve the ledger,
// but never let an older positive flag override the frozen task or response.
export function isIndependentPlacementEvidence({ issue, score }: DiscoveryHistoryEntry): boolean {
  return score.status === "scored" && score.independent && score.eligibleForPlacement && !score.barrier &&
    (score.credit === 0 || score.credit === 1) && isPlacementAnchor(issue);
}
