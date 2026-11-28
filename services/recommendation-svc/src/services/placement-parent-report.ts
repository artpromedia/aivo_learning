/**
 * J4 / D2 — compare the parent's report with the baseline's placement.
 *
 * The parent assessment records a reported comfort per academic domain
 * (reading / writing / math). The baseline's delivery-policy/2 placement puts
 * each subject at a band relative to the enrolled grade. Both are mapped onto
 * the same coarse grade-relative scale (0 well below … 3 above grade) and a
 * gap of two or more steps is a disagreement the approver must see before
 * deciding. Neither side overrides the other: the comparison is evidence.
 */
import { canonicalSubjectKey, gradeBandIndex, normalizeGradeBand } from "@aivo/scoring";

export interface PlacementParentReport {
  assessmentId?: string | null;
  submitterRelationship?: string | null;
  /** Reported comfort per parent-assessment domain (reading, writing, math). */
  comfort: Record<string, string | null | undefined>;
}

export type ParentReportAgreement = "agrees" | "differs" | "disagrees";

export interface ParentReportComparison {
  subjectKey: string;
  parentDomain: string;
  parentComfort: string;
  parentRank: number;
  baselineRank: number;
  agreement: ParentReportAgreement;
}

const RANK_LABELS = ["well below grade", "a little below grade", "at grade", "above grade"] as const;

/** Reported comfort → 0 low … 3 high (the parent-insight engine's vocabulary). */
function parentComfortRank(comfort: string | null | undefined): number | null {
  switch (comfort) {
    case "new":
      return 0;
    case "growing":
    case "building":
    case "buildingLevel":
    case "approaching":
      return 1;
    case "confident":
    case "ongrade":
    case "on_grade":
      return 2;
    case "advanced":
    case "above_grade":
    case "loves":
      return 3;
    default:
      return null;
  }
}

/** Placement band relative to the enrolled grade → the same 0 … 3 scale. */
function baselinePlacementRank(band: string, enrolledGrade: string): number | null {
  const b = normalizeGradeBand(band);
  const e = normalizeGradeBand(enrolledGrade);
  if (!b || !e) return null;
  const delta = gradeBandIndex(b) - gradeBandIndex(e);
  if (delta <= -2) return 0;
  if (delta === -1) return 1;
  if (delta === 0) return 2;
  return 3;
}

export function compareParentReportWithPlacement(
  subjectKey: string,
  band: string,
  enrolledGrade: string,
  report: PlacementParentReport | null | undefined,
): ParentReportComparison | null {
  if (!report) return null;
  const baselineRank = baselinePlacementRank(band, enrolledGrade);
  if (baselineRank === null) return null;
  for (const [domain, comfort] of Object.entries(report.comfort ?? {})) {
    if (canonicalSubjectKey(domain) !== subjectKey || typeof comfort !== "string") continue;
    const parentRank = parentComfortRank(comfort);
    if (parentRank === null) continue;
    const gap = Math.abs(parentRank - baselineRank);
    return {
      subjectKey,
      parentDomain: domain,
      parentComfort: comfort,
      parentRank,
      baselineRank,
      agreement: gap === 0 ? "agrees" : gap === 1 ? "differs" : "disagrees",
    };
  }
  return null;
}

/** Approver-facing sentence for a comparison. */
export function parentReportSummary(c: ParentReportComparison): string {
  const parent = RANK_LABELS[c.parentRank];
  const baseline = RANK_LABELS[c.baselineRank];
  if (c.agreement === "agrees") {
    return `The parent report for ${c.parentDomain} (${parent}) matches the baseline result.`;
  }
  if (c.agreement === "differs") {
    return `The parent report for ${c.parentDomain} (${parent}) is one step from the baseline result (${baseline}).`;
  }
  return (
    `The parent report and the baseline disagree for ${c.subjectKey}: the parent reported ` +
    `${parent}, but the baseline placed the learner ${baseline}. Please review both before approving.`
  );
}
