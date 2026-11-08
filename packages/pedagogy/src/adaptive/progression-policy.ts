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

export const PROGRESSION_POLICY_VERSION = "progression-policy/2" as const;

/**
 * PreK observation ladder (K12-5). PreK evidence is an adult's recorded
 * observation, not a scored item: only `independent` is a demonstrated
 * skill; `prompted` and `partner_assisted` are instructional facts; and
 * `not_observed` is a state (no opportunity, no engagement, declined) that
 * never counts as evidence of anything. Mirrors PREK_OBSERVATION_LEVELS in
 * @aivo/skill-graphs so the two contracts cannot drift apart.
 */
export const PREK_OBSERVATION_LEVELS = ["independent", "prompted", "partner_assisted", "not_observed"] as const;
export type PreKObservationLevel = (typeof PREK_OBSERVATION_LEVELS)[number];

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
  /**
   * PreK transition rule (K12-5, owner-approved PreK 2026-11-08). A PreK
   * skill is demonstrated only from `independent` observations: this many,
   * on at least `prekMinIndependentDays` distinct days, with at least one
   * in a setting or with materials different from the teaching routine
   * (transfer). Prompted, partner-assisted and not-observed records never
   * add up to demonstrated, and no observation is timed.
   */
  prekMinIndependentObservations: number;
  prekMinIndependentDays: number;
  prekRequireTransferSetting: boolean;
  /** Days after which a PreK demonstration needs a fresh independent observation. */
  prekFreshnessDays: number;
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
  prekMinIndependentObservations: 3,
  prekMinIndependentDays: 2,
  prekRequireTransferSetting: true,
  prekFreshnessDays: 30,
  approval: Object.freeze({
    status: "pending_owner_approval" as const,
    requiredApprovers: Object.freeze(["educational_measurement_owner", "product_owner"]),
    approvedBy: null,
    approvedAt: null,
  }),
});

/** One recorded PreK observation of a skill. */
export interface PreKObservation {
  level: PreKObservationLevel;
  /** ISO date (YYYY-MM-DD) of the observation. */
  date: string;
  /** True when observed in a setting or with materials different from the teaching routine. */
  transferSetting?: boolean;
}

export type PreKEvidenceState =
  | "demonstrated"
  | "emerging_independent"
  | "supported_only"
  | "not_observed";

/**
 * Apply the PreK transition rule to a skill's observations. Pure; the host
 * passes `today` so freshness is testable. Prompted and partner-assisted
 * records are reported as `supported_only` when nothing independent exists;
 * they never promote. An empty or all-not-observed history is `not_observed`,
 * which is a fact about opportunity, not about the learner.
 */
export function classifyPreKEvidence(
  observations: readonly PreKObservation[],
  today: string,
  policy: ProgressionPolicy = PROGRESSION_POLICY,
): { state: PreKEvidenceState; independent: number; days: number; transfer: boolean; fresh: boolean; reasons: string[] } {
  const independent = observations.filter((o) => o.level === "independent");
  const days = new Set(independent.map((o) => o.date)).size;
  const transfer = independent.some((o) => o.transferSetting === true);
  const latest = independent.map((o) => o.date).sort().at(-1);
  const ageDays = latest ? Math.floor((Date.parse(today) - Date.parse(latest)) / 86_400_000) : null;
  const fresh = ageDays !== null && ageDays <= policy.prekFreshnessDays;
  const reasons: string[] = [];
  if (independent.length < policy.prekMinIndependentObservations) reasons.push(`independent observations ${independent.length} < ${policy.prekMinIndependentObservations}`);
  if (days < policy.prekMinIndependentDays) reasons.push(`independent days ${days} < ${policy.prekMinIndependentDays}`);
  if (policy.prekRequireTransferSetting && !transfer) reasons.push("no independent observation in a transfer setting");
  if (independent.length > 0 && !fresh) reasons.push(`latest independent observation older than ${policy.prekFreshnessDays} days`);
  let state: PreKEvidenceState;
  if (reasons.length === 0) state = "demonstrated";
  else if (independent.length > 0) state = "emerging_independent";
  else if (observations.some((o) => o.level === "prompted" || o.level === "partner_assisted")) state = "supported_only";
  else state = "not_observed";
  return { state, independent: independent.length, days, transfer, fresh, reasons };
}
