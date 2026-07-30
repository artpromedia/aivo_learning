/**
 * Brain Clone — readiness policy (prompt §3).
 *
 * One authoritative readiness policy. The minimum default requirement is:
 *
 *     parent assessment submitted + learner baseline completed + required consent present
 *       = Brain Clone may begin
 *
 * Teacher / caregiver / therapist contributions and documents (IEP, support plan) are OPTIONAL
 * enrichments unless a district or learner-specific policy requires a specific contribution. We never
 * block the learner indefinitely while waiting for optional contributors.
 */

import {
  type CloneStatus,
  type ReadinessReport,
  type ReadinessSource,
  type SourceType,
} from "./types";

// 1.1: required care-team contributions now come from the canonical
// assessment-svc readiness projection, and an unreachable projection FAILS
// CLOSED (`requiredContributionsUnavailable` blocks the build) instead of
// silently dropping requirements.
export const POLICY_VERSION = "brain-clone-readiness-1.1";

/** A contributor or document the parent may invite/authorize. */
export interface ContributorInput {
  type: Extract<
    SourceType,
    "teacher_report" | "caregiver_report" | "therapist_report" | "iep_document" | "support_plan"
  >;
  /** "complete" = submitted & authorized; "pending" = invited, not yet responded. */
  status: "complete" | "pending" | "not_submitted";
  /** If present, the evidence is excluded and NOT counted, with this reason. */
  excludedReason?: "unauthorized" | "expired" | "invalid";
}

export interface ReadinessInput {
  learnerId: string;
  /** Required: the parent assessment has been submitted. */
  parentAssessmentSubmitted: boolean;
  /**
   * Required: the learner baseline is complete. This includes an accessible observational/assisted
   * baseline when the learner cannot complete a conventional direct assessment.
   */
  learnerBaselineComplete: boolean;
  /**
   * The baseline is FINALIZED but its synthesized profile revision still
   * awaits human review (assessment-svc `pending_review`). The build stays
   * blocked, but the parent must never be told to re-take a taken baseline.
   */
  learnerBaselineAwaitingReview?: boolean;
  /** How the baseline was completed — surfaced for transparency, does not change eligibility. */
  baselineMode?: "direct" | "observational" | "assisted";
  /** Required: parental consent is on file. */
  consentPresent: boolean;
  /** Optional enrichments. */
  contributors?: ContributorInput[];
  /**
   * District / learner policy: contribution types that are REQUIRED for this learner (rare). When a
   * required contribution is missing the build is blocked with a clear reason.
   */
  requiredContributions?: ContributorInput["type"][];
  /**
   * FAIL CLOSED: the canonical care-team readiness projection (assessment-svc)
   * is configured for this deployment but could not be read, so required
   * contributions cannot be verified. The build is blocked — requirements are
   * never silently dropped because their source was unreachable.
   */
  requiredContributionsUnavailable?: boolean;
  /** The current durable job status, if a job already exists. */
  jobStatus?: CloneStatus;
}

const CONTRIBUTOR_LABELS: Record<ContributorInput["type"], string> = {
  teacher_report: "Teacher input",
  caregiver_report: "Caregiver input",
  therapist_report: "Therapist input",
  iep_document: "IEP support information",
  support_plan: "Support plan",
};

function contributorRow(c: ContributorInput, required: boolean): ReadinessSource {
  if (c.excludedReason) {
    return { type: c.type, label: CONTRIBUTOR_LABELS[c.type], required, status: "excluded", excludedReason: c.excludedReason };
  }
  return {
    type: c.type,
    label: CONTRIBUTOR_LABELS[c.type],
    required,
    status: c.status === "complete" ? "complete" : c.status === "pending" ? "pending" : "not_submitted",
  };
}

/**
 * Derive the pre-build readiness status from the required-evidence state. When a job already exists,
 * its durable status wins (the job is the source of truth once it has started).
 */
function deriveStatus(requiredComplete: boolean, jobStatus?: CloneStatus): CloneStatus {
  if (jobStatus) return jobStatus;
  return requiredComplete ? "ready_to_build" : "awaiting_required_inputs";
}

/**
 * Evaluate readiness. Pure and deterministic so it can be unit-tested and reused by the API route,
 * the watch page, and the mobile app.
 */
export function evaluateReadiness(input: ReadinessInput): ReadinessReport {
  const blockers: string[] = [];
  if (!input.parentAssessmentSubmitted) blockers.push("Parent assessment has not been submitted yet.");
  if (!input.learnerBaselineComplete) {
    blockers.push(
      input.learnerBaselineAwaitingReview
        ? "The baseline is done — the learning profile is waiting for review before the build can start."
        : "Learner baseline has not been completed yet.",
    );
  }
  if (!input.consentPresent) blockers.push("Parental consent is required before AIVO can build the profile.");

  const required = new Set(input.requiredContributions ?? []);
  const contributors = input.contributors ?? [];

  // FAIL CLOSED: the canonical requirement source could not be read. Treat the
  // learner as not ready rather than assuming "no requirements".
  if (input.requiredContributionsUnavailable) {
    blockers.push("Care-team readiness is temporarily unavailable — required contributions can’t be verified yet. Please try again shortly.");
  }

  // Enforce any district/learner-required contributions.
  for (const reqType of required) {
    const found = contributors.find((c) => c.type === reqType);
    if (!found || found.status !== "complete" || found.excludedReason) {
      blockers.push(`${CONTRIBUTOR_LABELS[reqType]} is required by policy and is not yet available.`);
    }
  }

  // Required-evidence rows.
  const sources: ReadinessSource[] = [
    {
      type: "parent_report",
      label: "Parent assessment",
      required: true,
      status: input.parentAssessmentSubmitted ? "complete" : "pending",
    },
    {
      type: "learner_baseline",
      label:
        input.baselineMode === "observational"
          ? "Learner baseline (observational)"
          : input.baselineMode === "assisted"
            ? "Learner baseline (assisted)"
            : "Learner baseline",
      required: true,
      status: input.learnerBaselineComplete
        ? "complete"
        : input.learnerBaselineAwaitingReview
          ? "awaiting_review"
          : "pending",
    },
  ];

  // Optional/required contributor + document rows.
  for (const c of contributors) {
    sources.push(contributorRow(c, required.has(c.type)));
  }

  const optionalPending = sources.filter((s) => !s.required && s.status === "pending");

  const requiredComplete =
    input.parentAssessmentSubmitted && input.learnerBaselineComplete && input.consentPresent;
  const eligible = blockers.length === 0;

  return {
    learnerId: input.learnerId,
    eligible,
    status: deriveStatus(requiredComplete && eligible, input.jobStatus),
    requiredComplete,
    consentPresent: input.consentPresent,
    sources,
    blockers,
    optionalPending,
    policyVersion: POLICY_VERSION,
  };
}

/** "Built from N sources" headline for the readiness panel — counts only complete sources. */
export function builtFromSummary(report: ReadinessReport): { count: number; complete: string[]; pending: string[]; excluded: ReadinessSource[] } {
  const complete = report.sources.filter((s) => s.status === "complete");
  const pending = report.sources.filter((s) => s.status === "pending");
  const excluded = report.sources.filter((s) => s.status === "excluded");
  return {
    count: complete.length,
    complete: complete.map((s) => s.label),
    pending: pending.map((s) => s.label),
    excluded,
  };
}
