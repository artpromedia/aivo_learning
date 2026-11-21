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
  cumulative_step_ups?: number;
  context_note?: string;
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

export type TestimonialVerificationStatus =
  | "COMPOSITE_PILOT_FEEDBACK_PREVIEW"
  | "VERIFIED_GUARDIAN_CONSENT"
  | "DEIDENTIFIED_GUARDIAN_RELEASE_ON_FILE";

export type TestimonialSource = "PILOT_PARENT_TESTIMONIAL";

export type TestimonialChannel =
  | "web_testimonials"
  | "web_case_study"
  | "web_pricing"
  | "mobile_experiences"
  | "investor_teaser"
  | "console_monitor";

export interface ParentTestimonial {
  testimonial_id: string;
  learning_profile: string;
  developmental_band_label: string;
  attribution_label: string;
  outcome_theme: string;
  before_snapshot: string;
  after_snapshot: string;
  redacted_quote: string;
  is_supervision_spotlight?: boolean;
  /** Origin of the quotation, tracked separately from channel permissions. */
  testimonial_source?: TestimonialSource;
  /** Approved publication channels for this de-identified parent excerpt. */
  permitted_channels?: TestimonialChannel[];
  verification_status: TestimonialVerificationStatus;
  consent_record_hash: string;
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
  parent_testimonials: ParentTestimonial[];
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

export const ALLOWED_TESTIMONIAL_KEYS = new Set<string>([
  "testimonial_id",
  "learning_profile",
  "developmental_band_label",
  "attribution_label",
  "outcome_theme",
  "before_snapshot",
  "after_snapshot",
  "redacted_quote",
  "is_supervision_spotlight",
  "testimonial_source",
  "permitted_channels",
  "verification_status",
  "consent_record_hash",
]);

export const VALID_TESTIMONIAL_STATUSES = new Set<TestimonialVerificationStatus>([
  "COMPOSITE_PILOT_FEEDBACK_PREVIEW",
  "VERIFIED_GUARDIAN_CONSENT",
  "DEIDENTIFIED_GUARDIAN_RELEASE_ON_FILE",
]);

export const FORBIDDEN_MARGINAL_COUNTS = new Set<number>([6, 14, 27]);

const FORBIDDEN_LEARNER_TOKEN_RE = /_latent_channel|country|timezone|qatar|rewired|utc|2026-W/i;
const LEARNER_ID_RE = /^LRN-[0-9A-F]{4}$/;

/**
 * Word-bounded PII & cross-attribute triangulation pattern so short tokens like
 * "son" do not false-positive inside "lesson", and "Grades 3–5" is allowed
 * while exact single-grade disclosures ("Grade 4") are blocked.
 */
export const FORBIDDEN_TESTIMONIAL_PII_RE =
  /\b(?:qatar|doha|dubai|abu\s*dhabi|texas|minnesota|rewired|son|daughter|boy|girl|school|clinic)\b|\bdr\.|\bgrade\s*[0-9]+\b|\b[0-9]{1,2}(?:st|nd|rd|th)\s+grade(?:r)?\b|\bLRN-[0-9A-F]{4}\b/i;

/**
 * Validates parent testimonials at build/SSR time against FERPA, COPPA, FTC
 * 16 CFR Part 255, and Qatar PDPPL Art. 16 cross-attribute re-identification risks.
 */
export function verifyTestimonialSafety(
  testimonials: ParentTestimonial[],
  validProfiles?: Set<string>
): void {
  if (!Array.isArray(testimonials) || testimonials.length === 0) {
    throw new Error("Missing or empty parent_testimonials array");
  }

  const seenIds = new Set<string>();

  for (const item of testimonials) {
    const keys = Object.keys(item as unknown as Record<string, unknown>);
    const leaked = keys.filter((k) => !ALLOWED_TESTIMONIAL_KEYS.has(k));
    if (leaked.length > 0) {
      throw new Error(
        `Testimonial Security Violation: unwhitelisted / foreign-key fields on ${item.testimonial_id ?? "unknown"}: ${leaked.join(", ")}`
      );
    }

    if (!/^PT-\d{2}$/.test(item.testimonial_id) || seenIds.has(item.testimonial_id)) {
      throw new Error(`Invalid or duplicate testimonial_id: ${item.testimonial_id}`);
    }
    seenIds.add(item.testimonial_id);

    if (!VALID_TESTIMONIAL_STATUSES.has(item.verification_status)) {
      throw new Error(
        `Invalid verification_status on ${item.testimonial_id}: ${String(item.verification_status)}`
      );
    }

    if (!item.consent_record_hash || typeof item.consent_record_hash !== "string") {
      throw new Error(`Missing consent_record_hash on ${item.testimonial_id}`);
    }

    if (validProfiles && !validProfiles.has(item.learning_profile)) {
      throw new Error(
        `Testimonial ${item.testimonial_id} links to unknown learning_profile: ${item.learning_profile}`
      );
    }

    if (
      !item.attribution_label.startsWith("Parent of a ") ||
      !item.attribution_label.includes("Learner •") ||
      !item.attribution_label.endsWith("Pathway")
    ) {
      throw new Error(
        `Testimonial ${item.testimonial_id} violates generalized attribution formula: "${item.attribution_label}"`
      );
    }

    const inspectFields: Array<[string, string]> = [
      ["attribution_label", item.attribution_label],
      ["outcome_theme", item.outcome_theme],
      ["before_snapshot", item.before_snapshot],
      ["after_snapshot", item.after_snapshot],
      ["redacted_quote", item.redacted_quote],
      ["developmental_band_label", item.developmental_band_label],
    ];

    for (const [fieldName, text] of inspectFields) {
      const match = FORBIDDEN_TESTIMONIAL_PII_RE.exec(text);
      if (match) {
        throw new Error(
          `Testimonial PII Violation in ${item.testimonial_id}.${fieldName}: forbidden token "${match[0]}"`
        );
      }
    }
  }
}

/**
 * Runtime FERPA k-anonymity, schema-whitelist, anti-count-matching, testimonial PII,
 * and spotlight-vector validator executed before rendering any public or console
 * case-study surface.
 */
export function assertPublicPayloadSafety(payload: PublicCaseStudyPayload): void {
  const safety = payload?.governance_notice?.safety_verification;
  if (!safety) {
    throw new Error("Missing governance_notice.safety_verification block");
  }
  if (
    !safety.schema_whitelist_verified ||
    !safety.anti_count_matching_verified ||
    !safety.timezone_and_date_stripped
  ) {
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
      throw new Error(
        `Unwhitelisted / Leaked fields in blended_learner_summaries: ${leaked.join(", ")}`
      );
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
    throw new Error(
      "Leaked geographic, timezone, date, or latent channel token in blended_learner_summaries"
    );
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
      throw new Error(
        `Count-Matching Violation: profile (${profile}) count=${count} matches macro channel size`
      );
    }
  }

  for (const [band, count] of byBand.entries()) {
    if (count < 5) {
      throw new Error(`k-Anonymity Violation: band (${band}) has k=${count} < 5`);
    }
    if (FORBIDDEN_MARGINAL_COUNTS.has(count)) {
      throw new Error(
        `Count-Matching Violation: band (${band}) count=${count} matches macro channel size`
      );
    }
  }

  verifyTestimonialSafety(payload.parent_testimonials, new Set(byProfile.keys()));
}
