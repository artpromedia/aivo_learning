export interface SafetyVerification {
  schema_whitelist_verified: boolean;
  minimum_joint_k: number;
  minimum_disability_profile_k: number;
  anti_count_matching_verified: boolean;
  timezone_and_date_stripped: boolean;
}

export interface GovernanceNotice {
  disclosure_badge: string;
  safety_verification: SafetyVerification;
}

export interface HeadlineMetrics {
  total_learners: number;
  learners_with_significant_gain_pct: number;
  mean_grade_mastery_lift_pts: number;
  mean_gle_closed: number;
  median_weekly_monitoring_seconds: number;
  mean_post_checkin_4wk_lift_pts: number;
}

export interface BeforeAfterCohortOverview {
  before_mastery_mean: number;
  after_mastery_mean: number;
  before_gle_gap_mean: number;
  after_gle_gap_mean: number;
  before_scaffolding_gle_mean: number;
  after_scaffolding_gle_mean: number;
  before_completion_pct_mean: number;
  after_completion_pct_mean: number;
}

export interface DisabilityProfileOutcome {
  learning_profile: string;
  learners_count: number;
  accommodation_summary: string;
  before_mastery: number;
  after_mastery: number;
  net_mastery_gain: number;
  before_gle_gap: number;
  after_gle_gap: number;
  gle_gap_closed: number;
  before_scaffolding_gle: number;
  after_scaffolding_gle: number;
  before_completion_pct: number;
  after_completion_pct: number;
}

export interface PilotFootprintSummaryCard {
  segment_title: string;
  learners_count: number;
  before_mastery_mean: number;
  after_mastery_mean: number;
  mean_mastery_lift_pts: number;
  mean_gle_gap_closed: number;
  primary_strength_observed: string;
}

export interface WeeklyTrajectoryPoint {
  pilot_week: number;
  mean_assisted_accuracy: number;
  mean_grade_mastery: number;
  mean_scaffolding_gle: number;
  mean_active_minutes: number;
  rigor_step_ups: number;
}

export interface DomainLiftComparisonPoint {
  domain: "ELA" | "Math" | "Science" | "SEL" | "Speech_Fluency" | string;
  before_mastery: number;
  after_mastery: number;
}

export interface DomainShiftPoint {
  domain: "ELA" | "Math" | "Science" | "SEL" | "Speech_Fluency" | string;
  before_mastery: number;
  after_mastery: number;
  net_gain: number;
  before_scaffolding_gle: number;
  after_scaffolding_gle: number;
}

export interface MilestoneCheckpoint {
  pilot_week: number;
  stage_label: string;
  mastery: number;
  scaffolding_gle: number;
}

export interface BlendedLearnerSummary {
  learner_id: string;
  developmental_band: string;
  learning_profile: string;
  accommodation_summary: string;
  before_mastery: number;
  after_mastery: number;
  net_mastery_gain: number;
  before_gle_gap: number;
  after_gle_gap: number;
  gle_gap_closed: number;
  before_scaffolding_gle: number;
  after_scaffolding_gle: number;
  before_completion_pct: number;
  after_completion_pct: number;
  rigor_step_ups: number;
  domain_before_after: DomainShiftPoint[];
  milestone_checkpoints: MilestoneCheckpoint[];
}

export interface MonitoringCheckinEvent {
  learner_id: string;
  learning_profile: string;
  pilot_week: number;
  prompt_type: "Modality_Recalibration" | "Dosage_Routine_Nudge" | string;
  review_time_seconds: number;
  baseline_at_prompt: number;
  post_4wk_lift_pts: number;
}

export interface PublicCaseStudyPayload {
  governance_notice: GovernanceNotice;
  headline_metrics: HeadlineMetrics;
  before_after_cohort_overview: BeforeAfterCohortOverview;
  disability_profile_outcomes: DisabilityProfileOutcome[];
  pilot_footprint_summary_cards: PilotFootprintSummaryCard[];
  cohort_weekly_trajectory: WeeklyTrajectoryPoint[];
  domain_lift_comparison: DomainLiftComparisonPoint[];
  blended_learner_summaries: BlendedLearnerSummary[];
  monitoring_checkins_feed: MonitoringCheckinEvent[];
}

export const ALLOWED_LEARNER_KEYS = new Set<string>([
  "learner_id",
  "developmental_band",
  "learning_profile",
  "accommodation_summary",
  "before_mastery",
  "after_mastery",
  "net_mastery_gain",
  "before_gle_gap",
  "after_gle_gap",
  "gle_gap_closed",
  "before_scaffolding_gle",
  "after_scaffolding_gle",
  "before_completion_pct",
  "after_completion_pct",
  "rigor_step_ups",
  "domain_before_after",
  "milestone_checkpoints",
]);

export const FORBIDDEN_MARGINAL_COUNTS = new Set<number>([6, 14, 27]);

const FORBIDDEN_LEARNER_TOKEN_RE = /_latent_channel|country|timezone|qatar|rewired|utc|2026-W/i;
const LEARNER_ID_RE = /^LRN-[0-9A-F]{4}$/;

/**
 * Runtime FERPA k-anonymity, schema-whitelist, anti-count-matching, and
 * spotlight-vector validator executed before rendering any public or console
 * case-study surface.
 */
export function assertPublicPayloadSafety(payload: PublicCaseStudyPayload): void {
  const safety = payload?.governance_notice?.safety_verification;
  if (!safety) {
    throw new Error("Missing governance_notice.safety_verification block");
  }
  if (!safety.schema_whitelist_verified || !safety.anti_count_matching_verified || !safety.timezone_and_date_stripped) {
    throw new Error("Safety verification flags incomplete on public payload");
  }
  if (safety.minimum_joint_k < 5) {
    throw new Error(
      `k-Anonymity Violation: safety_verification.minimum_joint_k=${safety.minimum_joint_k} (< 5)`
    );
  }
  if (safety.minimum_disability_profile_k < 5) {
    throw new Error(
      `k-Anonymity Violation: safety_verification.minimum_disability_profile_k=${safety.minimum_disability_profile_k} (< 5)`
    );
  }

  const learners = payload.blended_learner_summaries;
  if (!Array.isArray(learners) || learners.length === 0) {
    throw new Error("Empty or invalid blended_learner_summaries array");
  }

  const jointCells = new Map<string, number>();
  const byProfile = new Map<string, number>();
  const byBand = new Map<string, number>();

  for (const rec of learners) {
    const recordKeys = Object.keys(rec as unknown as Record<string, unknown>);
    const leaked = recordKeys.filter((k) => !ALLOWED_LEARNER_KEYS.has(k));
    if (leaked.length > 0) {
      throw new Error(`Unwhitelisted / Leaked fields in blended_learner_summaries: ${leaked.join(", ")}`);
    }

    if (!LEARNER_ID_RE.test(rec.learner_id)) {
      throw new Error(`Unwhitelisted / Leaked learner_id format: ${rec.learner_id}`);
    }

    if (!Array.isArray(rec.domain_before_after) || rec.domain_before_after.length !== 5) {
      throw new Error(
        `Invalid domain_before_after vector on ${rec.learner_id}: expected 5 domains`
      );
    }

    if (!Array.isArray(rec.milestone_checkpoints) || rec.milestone_checkpoints.length !== 4) {
      throw new Error(
        `Invalid milestone_checkpoints vector on ${rec.learner_id}: expected 4 stages`
      );
    }

    const jointKey = `${rec.developmental_band}::${rec.learning_profile}`;
    jointCells.set(jointKey, (jointCells.get(jointKey) ?? 0) + 1);
    byProfile.set(rec.learning_profile, (byProfile.get(rec.learning_profile) ?? 0) + 1);
    byBand.set(rec.developmental_band, (byBand.get(rec.developmental_band) ?? 0) + 1);
  }

  const serializedLearners = JSON.stringify(learners);
  if (FORBIDDEN_LEARNER_TOKEN_RE.test(serializedLearners)) {
    throw new Error("Leaked geographic, timezone, date, or latent channel token in blended_learner_summaries");
  }

  for (const [cellKey, count] of jointCells.entries()) {
    if (count < 5) {
      throw new Error(`k-Anonymity Violation: joint cell (${cellKey}) has k=${count} < 5`);
    }
  }

  for (const [profile, count] of byProfile.entries()) {
    if (count < 5) {
      throw new Error(`k-Anonymity Violation: profile (${profile}) has k=${count} < 5`);
    }
    if (FORBIDDEN_MARGINAL_COUNTS.has(count)) {
      throw new Error(`Count-Matching Violation: profile (${profile}) count=${count} matches macro channel size`);
    }
  }

  for (const [band, count] of byBand.entries()) {
    if (count < 5) {
      throw new Error(`k-Anonymity Violation: band (${band}) has k=${count} < 5`);
    }
    if (FORBIDDEN_MARGINAL_COUNTS.has(count)) {
      throw new Error(`Count-Matching Violation: band (${band}) count=${count} matches macro channel size`);
    }
  }
}
