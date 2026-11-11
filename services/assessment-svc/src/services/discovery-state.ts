/**
 * The learner's Discovery run as ONE canonical state (client request OD-2 §4).
 *
 * The runners used to derive "can start / resume / finalize / done" from the
 * responses of the start, respond and finalize calls they happened to make.
 * This is the same answer read from canonical rows, in the state vocabulary
 * the clients asked for. It is a view over the onboarding projection's
 * `baselineRun` block (services/onboarding-projection.ts), never a second
 * evaluation: one policy decides the run's state, and this names it.
 *
 *   baselineRun.state      ->  state
 *   consent_required       ->  waiting           (guardian_consent_required)
 *   evidence_syncing       ->  waiting           (evidence_syncing)
 *   blocked                ->  waiting           (required_inputs_incomplete)
 *   startable              ->  startable
 *   running                ->  in_progress
 *   paused                 ->  paused
 *   responses_complete     ->  ready_to_finalize
 *   finalize_blocked       ->  finalize_blocked  (typed reason)
 *   saved                  ->  finalized
 *   stale_review           ->  finalized         (the review has to happen again)
 *   acknowledged           ->  reviewed
 *
 * `superseded` is about a SESSION, not the learner: it is the answer for a
 * session id that is no longer the learner's run (it was abandoned, or a
 * later run exists). `currentSessionId` then names the run to use instead.
 *
 * A learner session gets the neutral view: no reason, no blocker code, no
 * backend run state, and a blocked finalize reads as plain `waiting` (the
 * same rule as `evaluateLearnerWaiting`).
 */
import type { AdaptiveOnboardingProjectionV1, OnboardingBaselineRunState } from "./onboarding-projection.js";
import type { BaselineFinalizationStatus } from "./baseline-run-state.js";

export const DISCOVERY_STATE_VERSION = "discovery-state-1.0";

export type DiscoveryState =
  | "waiting"
  | "startable"
  | "in_progress"
  | "paused"
  | "ready_to_finalize"
  | "finalize_blocked"
  | "finalized"
  | "reviewed"
  | "superseded";

export type DiscoveryBlockedReason =
  | "guardian_consent_required"
  | "evidence_syncing"
  | "required_inputs_incomplete"
  | "finalize_prerequisites_incomplete"
  | "grade_unresolvable"
  | "bank_integrity";

export interface DiscoveryStateV1 {
  projectionVersion: typeof DISCOVERY_STATE_VERSION;
  learnerId: string;
  state: DiscoveryState;
  /** The session `state` is about: the learner's run, or the session asked for. */
  sessionId: string | null;
  /** The revision finalized from THAT session; null until it exists. */
  profileVersion: number | null;
  profileRevisionId: string | null;
  /** Why the run cannot move, for an adult. Always null for a learner session. */
  blockedReason: DiscoveryBlockedReason | null;
  /** Readiness / finalize machine codes behind `blockedReason` (adults only). */
  blockerCodes: string[];
  /** The backend's own run state (contract ledger 2.2). Null for a learner session. */
  runState: OnboardingBaselineRunState | null;
  /** When `state` is `superseded`: the learner's current run, if there is one. */
  currentSessionId: string | null;
  evaluatedAt: string;
}

const STATE: Readonly<Record<OnboardingBaselineRunState, DiscoveryState>> = {
  consent_required: "waiting",
  evidence_syncing: "waiting",
  blocked: "waiting",
  startable: "startable",
  running: "in_progress",
  paused: "paused",
  responses_complete: "ready_to_finalize",
  finalize_blocked: "finalize_blocked",
  saved: "finalized",
  stale_review: "finalized",
  acknowledged: "reviewed",
};

function blockedReasonOf(runState: OnboardingBaselineRunState, codes: readonly string[]): DiscoveryBlockedReason | null {
  switch (runState) {
    case "consent_required":
      return "guardian_consent_required";
    case "evidence_syncing":
      return "evidence_syncing";
    case "blocked":
      return "required_inputs_incomplete";
    case "finalize_blocked":
      if (codes.includes("baseline_grade_unresolvable")) return "grade_unresolvable";
      if (codes.includes("baseline_bank_integrity")) return "bank_integrity";
      return "finalize_prerequisites_incomplete";
    default:
      return null;
  }
}

export function evaluateDiscoveryState(input: {
  projection: AdaptiveOnboardingProjectionV1;
  /** `learner` gets the neutral view. */
  audience: "learner" | "adult";
  /**
   * The session the caller asked about, when it is NOT the learner's current
   * run (the route resolves it from canonical rows); absent otherwise.
   */
  otherSession?: BaselineFinalizationStatus | null;
  now?: Date;
}): DiscoveryStateV1 {
  const { projection, audience } = input;
  const run = projection.baselineRun;
  const current = run.run;
  const evaluatedAt = (input.now ?? new Date()).toISOString();
  const base = {
    projectionVersion: DISCOVERY_STATE_VERSION,
    learnerId: projection.learnerId,
    evaluatedAt,
  } as const;

  if (input.otherSession) {
    const other = input.otherSession;
    return {
      ...base,
      state: "superseded",
      sessionId: other.sessionId,
      profileVersion: other.revision?.profileVersion ?? null,
      profileRevisionId: other.revision?.id ?? null,
      blockedReason: null,
      blockerCodes: [],
      runState: null,
      currentSessionId: current?.sessionId ?? null,
    };
  }

  const finished = run.state === "saved" || run.state === "stale_review" || run.state === "acknowledged";
  // Before a first start there is no session; a finished run reports the
  // revision finalized from it, never another run's.
  const sessionId = current?.sessionId ?? null;
  const revision = finished ? (current?.revision ?? null) : null;
  const shared = {
    ...base,
    sessionId,
    profileVersion: revision?.profileVersion ?? null,
    profileRevisionId: revision?.id ?? null,
    currentSessionId: null,
  };

  if (audience === "learner") {
    const state = STATE[run.state];
    return {
      ...shared,
      // No reason reaches the learner: a blocked finalize is plain waiting,
      // and an adult's review status is not the learner's to see.
      state: state === "finalize_blocked" ? "waiting" : state === "reviewed" ? "finalized" : state,
      blockedReason: null,
      blockerCodes: [],
      runState: null,
    };
  }

  return {
    ...shared,
    state: STATE[run.state],
    blockedReason: blockedReasonOf(run.state, run.resolution.blockerCodes),
    blockerCodes: [...run.resolution.blockerCodes],
    runState: run.state,
  };
}
