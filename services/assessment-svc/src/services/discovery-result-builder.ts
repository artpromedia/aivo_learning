import { createHash } from "node:crypto";
import type { DiscoveryResultsRow } from "@aivo/aivo-intelligence-contracts";
import type { DiscoveryIssue, DiscoveryScore } from "./discovery-studio-scoring.js";
import { isIndependentPlacementEvidence } from "./discovery-placement-eligibility.js";

export interface ScoredServing { issue: DiscoveryIssue; score: DiscoveryScore }

function itemGrade(band: string): number | null {
  const match = /^(?:grade[ _-]*)?(K|[1-9]|1[0-2])$/i.exec(band.trim());
  return !match ? null : match[1]!.toUpperCase() === "K" ? 0 : Number(match[1]);
}

export function buildDiscoveryRows(history: readonly ScoredServing[]): DiscoveryResultsRow[] {
  const groups = new Map<string, ScoredServing[]>();
  for (const item of history) {
    const { domain, strand } = item.issue.activity;
    // Reading and writing can share both the ELA domain and a bank strand label.
    const key = JSON.stringify([item.issue.section, domain, strand]);
    const group = groups.get(key) ?? [];
    group.push(item);
    groups.set(key, group);
  }
  return Array.from(groups, ([identity, items]) => {
    const { domain, strand } = items[0]!.issue.activity;
    const reviewed = items.filter(isIndependentPlacementEvidence);
    const independentCount = reviewed.length;
    const correct = reviewed.filter(({ score }) => score.credit === 1);
    // An authored item grade can identify material for instruction. It cannot
    // establish a measured grade equivalent, even with a perfect response.
    const grades = correct.map(({ issue }) => itemGrade(issue.gradeBand));
    const consistentGrade = grades.length >= 2 && grades.every(g => g !== null && g === grades[0])
      ? grades[0] : null;
    const pending = items.some(({ score }) => score.status === "review_required");
    const documented = items.some(({ score }) => score.status === "observed");
    const supplemental = items.some(({ score }) => score.status === "scored");
    let status: DiscoveryResultsRow["status"] = "insufficient";
    let result = "There is too little independent evidence to choose a starting point.";
    let nextStep = "Offer an accessible check for this skill.";
    if (independentCount) {
      status = consistentGrade != null ? "instructional_start" : "provisional";
      result = consistentGrade != null
        ? "Try " + (consistentGrade === 0 ? "kindergarten" : "Grade " + consistentGrade) + " practice for this skill."
        : "An initial sample of this skill is available. Confirm the instructional starting point.";
      nextStep = "Recheck this skill during the first lessons.";
    } else if (pending) {
      status = "pending"; result = "The learner submitted work that needs a qualified review.";
      nextStep = "Review this response before using it for placement.";
    } else if (documented) {
      status = "observed"; result = "The learner shared an observation or response.";
      nextStep = "Use this as context when planning support.";
    } else if (supplemental) {
      status = "provisional"; result = "The learner tried a practice item with no verified placement link.";
      nextStep = "Confirm this skill with an independently scored, reviewed item.";
    }
    return {
      key: "strand-" + createHash("sha256").update(identity).digest("hex").slice(0,24),
      domain, strand, status, result,
      evidence: items.length + " submitted, " + independentCount + " independent reviewed, " + correct.length + " fully correct." +
        (pending ? " Additional work awaits review." : ""),
      confidence: independentCount ? "Provisional. The available items do not establish a measured grade equivalent."
        : "Placement confidence is unavailable for this sample.",
      nextStep, sourceRefs: items.map(({ issue }) => issue.activity.id),
    };
  });
}

export function candidateEvidence(history: readonly ScoredServing[]) {
  return history.map(({ issue, score }) => ({
    domain: issue.activity.domain, strand: issue.activity.strand, itemId: issue.activity.id,
    gradeBand: issue.gradeBand, correct: score.credit == null ? null : score.credit === 1,
    eligibleForPlacement: isIndependentPlacementEvidence({ issue, score }),
    bankItemId: issue.bankItemId, bankVersion: issue.bankVersion, bankHash: issue.bankHash,
  }));
}

/** This is the reviewed four-area discovery blueprint, not a K–12 subject catalogue. */
export function unadministeredDiscoveryRows(history:readonly ScoredServing[]):DiscoveryResultsRow[] {
  const plan=[
    ["math","Mathematics","Mathematical reasoning"],
    ["ela.reading","English language arts","Reading"],
    ["ela.writing","English language arts","Writing"],
    ["sel","Social and emotional learning","Everyday situations"],
  ] as const;
  return plan.filter(([section])=>!history.some(i=>i.issue.section===section)).map(([key,domain,strand])=>({
    key:"unadministered-"+key,domain,strand,status:"not_assessed",result:"This area was not administered during this discovery round.",
    evidence:"No submitted discovery items in this area.",confidence:"No conclusion is available.",
    nextStep:"Gather evidence for this area if it is part of the learner’s instructional plan.",sourceRefs:[],
  }));
}
