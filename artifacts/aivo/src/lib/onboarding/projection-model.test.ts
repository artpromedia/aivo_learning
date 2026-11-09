/**
 * Onboarding projection view-model: stage label leaves, next-action routing
 * (existing surfaces only), and the defensive resume-stage pick — all against
 * the canonical adaptive-onboarding-1.0 vocabulary.
 */
import { describe, it, expect } from "vitest";
import type {
  AdaptiveOnboardingProjectionV1,
  OnboardingNextAction,
  OnboardingStage,
} from "@/lib/api/onboarding-projection";
import { ONBOARDING_STAGE_IDS } from "@/lib/api/onboarding-projection";
import {
  nextActionRouteFor,
  resumeStage,
  stageLabelKey,
  stageSatisfied,
} from "./projection-model";

const stage = (id: OnboardingStage["id"], status: OnboardingStage["status"]): OnboardingStage => ({
  id,
  status,
  blockers: [],
});

describe("stageLabelKey", () => {
  it("maps every canonical stage id to a distinct i18n leaf", () => {
    const leaves = ONBOARDING_STAGE_IDS.map((id) => stageLabelKey(id));
    expect(leaves).toEqual([
      "addLearner",
      "parentAssessment",
      "contributors",
      "officialRecord",
      "baseline",
      "profileReview",
      "brainApproval",
    ]);
    expect(new Set(leaves).size).toBe(ONBOARDING_STAGE_IDS.length);
  });

  it("gives unknown/future ids the generic leaf instead of throwing", () => {
    expect(stageLabelKey("warp_drive")).toBe("generic");
  });
});

describe("nextActionRouteFor", () => {
  const routeFor = (nextAction: OnboardingNextAction) =>
    nextActionRouteFor({ nextAction }, "learner-1");

  it("routes every action code to an existing surface, carrying the learner", () => {
    expect(routeFor("complete_parent_assessment")).toBe("/onboarding/assessment?learnerId=learner-1");
    expect(routeFor("resolve_required_contributors")).toBe("/parent/learners/learner-1/readiness");
    expect(routeFor("review_official_record")).toBe(
      "/onboarding/official-record?learnerId=learner-1",
    );
    expect(routeFor("start_baseline")).toBe("/onboarding/baseline-adaptive?learnerId=learner-1");
    expect(routeFor("resume_baseline")).toBe("/onboarding/baseline-adaptive?learnerId=learner-1");
    expect(routeFor("review_profile")).toBe("/profile-review/learner-1");
    expect(routeFor("approve_brain")).toBe("/onboarding/brain-review?learnerId=learner-1");
    expect(routeFor("start_first_lesson")).toBe("/onboarding/pin-gate?learnerId=learner-1");
  });

  it("encodes the learner id and falls back to the readiness center on unknown codes", () => {
    expect(nextActionRouteFor({ nextAction: "complete_parent_assessment" }, "a b")).toBe(
      "/onboarding/assessment?learnerId=a%20b",
    );
    expect(
      nextActionRouteFor(
        { nextAction: "future_action" as AdaptiveOnboardingProjectionV1["nextAction"] },
        "learner-1",
      ),
    ).toBe("/parent/learners/learner-1/readiness");
  });
});

describe("resumeStage", () => {
  it("honors the server currentStage when it is a known id", () => {
    expect(
      resumeStage({ currentStage: "baseline", stages: [stage("baseline", "active")] }),
    ).toBe("baseline");
  });

  it("falls back to the first non-complete/non-optional known stage for unknown ids", () => {
    expect(
      resumeStage({
        currentStage: "warp_drive" as AdaptiveOnboardingProjectionV1["currentStage"],
        stages: [
          stage("add_learner", "complete"),
          stage("parent_assessment", "complete"),
          stage("official_record", "optional"),
          stage("baseline", "blocked"),
        ],
      }),
    ).toBe("baseline");
  });

  it("lands on the last stage when everything is satisfied", () => {
    expect(
      resumeStage({
        currentStage: "warp_drive" as AdaptiveOnboardingProjectionV1["currentStage"],
        stages: [stage("add_learner", "complete"), stage("official_record", "optional")],
      }),
    ).toBe("brain_approval");
  });
});

describe("stageSatisfied", () => {
  const projection = {
    stages: [
      stage("parent_assessment", "complete"),
      stage("official_record", "optional"),
      stage("baseline", "active"),
    ],
  };

  it("treats complete and optional as satisfied; active/blocked/pending as not", () => {
    expect(stageSatisfied(projection, "parent_assessment")).toBe(true);
    expect(stageSatisfied(projection, "official_record")).toBe(true);
    expect(stageSatisfied(projection, "baseline")).toBe(false);
  });

  it("never claims satisfaction for a stage the server did not report", () => {
    expect(stageSatisfied(projection, "brain_approval")).toBe(false);
  });
});
