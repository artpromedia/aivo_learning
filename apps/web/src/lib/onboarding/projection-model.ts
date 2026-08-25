/**
 * Adaptive-onboarding projection view-model.
 *
 * PURE functions only: everything here maps the CANONICAL onboarding
 * projection (assessment-svc `adaptive-onboarding-1.0`, fetched via
 * getAdaptiveOnboardingProjection) onto display states and web routes.
 * Nothing in this module may override `canStartBaseline`/`canFinalizeBaseline`
 * or re-derive stage completion — the server projection is the truth and this
 * file only translates it. Shared web/native through the `@/` alias, exactly
 * like lib/readiness/model.ts.
 */
import type {
  AdaptiveOnboardingProjectionV1,
  OnboardingNextAction,
  OnboardingStageId,
} from "@/lib/api/onboarding-projection";
import { ONBOARDING_STAGE_IDS } from "@/lib/api/onboarding-projection";

// ---------------------------------------------------------------------------
// Stage labels (machine ids → i18n leaf ids)
// ---------------------------------------------------------------------------

/** i18n leaves under a parent.onboarding.stages.* namespace (strings land in a
 *  later copy pass — this module only fixes the leaf vocabulary). */
const STAGE_LABEL_KEYS: Record<OnboardingStageId, string> = {
  add_learner: "addLearner",
  parent_assessment: "parentAssessment",
  contributors: "contributors",
  official_record: "officialRecord",
  baseline: "baseline",
  profile_review: "profileReview",
  brain_approval: "brainApproval",
};

/** Leaf id for a stage — unknown/future ids get the generic leaf. */
export function stageLabelKey(stageId: string): string {
  return STAGE_LABEL_KEYS[stageId as OnboardingStageId] ?? "generic";
}

// ---------------------------------------------------------------------------
// Next-action routing (machine codes → existing web surfaces)
// ---------------------------------------------------------------------------

/**
 * Web route for the projection's next action. Every target is an EXISTING
 * surface today:
 *   - the parent assessment flow chains into the topology-aware baseline
 *     runner on submit, so complete_parent_assessment routes there;
 *   - resolve_required_contributors routes to the Readiness Center (the
 *     gate list is where remind/replace/waive live);
 *   - review_official_record routes to the dedicated official-record
 *     onboarding station (upload → guardian claim review → canonical
 *     official evidence — /onboarding/official-record);
 *   - start/resume_baseline both route to the adaptive runner, which resumes
 *     an in-progress server session on its own;
 *   - approve_brain routes to the onboarding brain-review surface;
 *   - start_first_lesson routes through the PIN gate (always carrying the
 *     learner — a bare pin-gate resolves roster[0], the wrong child for any
 *     multi-learner family).
 */
export function nextActionRouteFor(
  projection: Pick<AdaptiveOnboardingProjectionV1, "nextAction">,
  learnerId: string,
): string {
  const id = encodeURIComponent(learnerId);
  switch (projection.nextAction as OnboardingNextAction) {
    case "complete_parent_assessment":
      return `/onboarding/assessment?learnerId=${id}`;
    case "resolve_required_contributors":
      return `/parent/learners/${id}/readiness`;
    case "review_official_record":
      return `/onboarding/official-record?learnerId=${id}`;
    case "start_baseline":
    case "resume_baseline":
      return `/onboarding/baseline-adaptive?learnerId=${id}`;
    case "review_profile":
      return `/profile-review/${id}`;
    case "approve_brain":
      return `/onboarding/brain-review?learnerId=${id}`;
    case "start_first_lesson":
      return `/onboarding/pin-gate?learnerId=${id}`;
    default:
      // Unknown/future action codes fall back to the Readiness Center rather
      // than guessing a deeper flow.
      return `/parent/learners/${id}/readiness`;
  }
}

// ---------------------------------------------------------------------------
// Resume stage
// ---------------------------------------------------------------------------

/**
 * The stage a resuming flow should re-open at: the server's currentStage when
 * it is a known id, else the first non-complete/non-optional stage from the
 * ordered list (defensive against a newer server vocabulary), else the last
 * known stage.
 */
export function resumeStage(
  projection: Pick<AdaptiveOnboardingProjectionV1, "currentStage" | "stages">,
): OnboardingStageId {
  if ((ONBOARDING_STAGE_IDS as readonly string[]).includes(projection.currentStage)) {
    return projection.currentStage;
  }
  const fallback = projection.stages.find(
    (s) =>
      s.status !== "complete" &&
      s.status !== "optional" &&
      (ONBOARDING_STAGE_IDS as readonly string[]).includes(s.id),
  );
  return fallback?.id ?? "brain_approval";
}

/** True when a stage is finished or explicitly optional (skippable). */
export function stageSatisfied(
  projection: Pick<AdaptiveOnboardingProjectionV1, "stages">,
  stageId: OnboardingStageId,
): boolean {
  const stage = projection.stages.find((s) => s.id === stageId);
  // A stage the server did not report cannot be claimed satisfied.
  return stage != null && (stage.status === "complete" || stage.status === "optional");
}
