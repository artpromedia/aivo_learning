/**
 * Progression / evidence-volume policy (red-team review Oct 2026, R07;
 * Devin mission Workstream 5).
 *
 * ONE named, versioned threshold registry shared by the scaffold ladder,
 * the per-skill evidence state, the sequencer's mastery view and the
 * instruction contract — so no path can fade support or promote difficulty
 * on less evidence than another.
 *
 * GOVERNANCE: these numbers are engineering defaults carried over from the
 * existing ladder (80 % unaided-correct, two qualifying sessions) plus the
 * minimum-volume floors the review found missing (a one-item session must
 * not count as a qualifying independent session). They are NOT tuned to
 * make any test pass and they are NOT yet approved by the educational-
 * measurement / product owners — `approval.status` says so. Changing a
 * number is a policy change: bump `POLICY_VERSION`, record the approver.
 */

export const PROGRESSION_POLICY_VERSION = "progression-policy/1" as const;

export interface ProgressionPolicy {
  version: typeof PROGRESSION_POLICY_VERSION;
  /** Unaided-correct ratio a session needs to count toward fading. */
  fadeMinCorrectRatio: number;
  /** Qualifying independent sessions in a row required to fade one rung. */
  fadeMinQualifyingSessions: number;
  /**
   * Minimum graded (independent) items a session must contain to be a
   * QUALIFYING session at all. Below this the session is "insufficient":
   * it neither advances nor resets the streak (R07: two one-item sessions
   * previously faded a rung).
   */
  fadeMinItemsPerSession: number;
  /** Minimum independent items accumulated across the qualifying streak. */
  fadeMinItemsAcrossStreak: number;
  /** masteryAfter score (0–100) at or above which an observation is "mastered". */
  masteryScoreThreshold: number;
  /**
   * Observations (sessions) with mastery-level scores needed before a skill
   * is treated as mastered by the sequencer. One good session is evidence,
   * not mastery.
   */
  masteryMinObservations: number;
  /** A later observation below this fraction of the threshold is a credible regression. */
  regressionScoreThreshold: number;
  /** Days after which mastery evidence is stale and needs a retention check. */
  masteryFreshnessDays: number;
  /** Delayed retention/transfer check offset for the contract's retention plan. */
  retentionCheckAfterDays: number;
  /**
   * Evidence-volume tiers for the instructional ESTIMATE shown to adults
   * (WS8 D "confidence: early | moderate | high"): independent items on the
   * bound skill set. Labelled as volume, never as a mastery percentage.
   */
  estimateModerateMinIndependentItems: number;
  estimateConfidentMinIndependentItems: number;
  approval: {
    status: "pending_owner_approval" | "approved";
    /** Named role that must sign: educational measurement + product owner. */
    requiredApprovers: readonly string[];
    approvedBy: string | null;
    approvedAt: string | null;
  };
}

export const PROGRESSION_POLICY: ProgressionPolicy = Object.freeze({
  version: PROGRESSION_POLICY_VERSION,
  fadeMinCorrectRatio: 0.8,
  fadeMinQualifyingSessions: 2,
  fadeMinItemsPerSession: 4,
  fadeMinItemsAcrossStreak: 8,
  masteryScoreThreshold: 70,
  masteryMinObservations: 2,
  regressionScoreThreshold: 60,
  masteryFreshnessDays: 45,
  retentionCheckAfterDays: 7,
  estimateModerateMinIndependentItems: 10,
  estimateConfidentMinIndependentItems: 20,
  approval: Object.freeze({
    status: "pending_owner_approval" as const,
    requiredApprovers: Object.freeze(["educational_measurement_owner", "product_owner"]),
    approvedBy: null,
    approvedAt: null,
  }),
});
