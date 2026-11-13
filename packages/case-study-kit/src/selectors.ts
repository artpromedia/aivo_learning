import type {
  BlendedLearnerSummary,
  ParentTestimonial,
  PublicCaseStudyPayload,
} from "./types";

export const PINNED_FEATURED_LEARNER_ID = "LRN-1531";
export const TOTAL_DOMAIN_TRACKS = 235;

export function getFeaturedLearner(
  payload: PublicCaseStudyPayload
): BlendedLearnerSummary {
  return (
    payload.blended_learner_summaries.find(
      (l) => l.learner_id === PINNED_FEATURED_LEARNER_ID
    ) ?? payload.blended_learner_summaries[0]
  );
}

export function getTotalRigorStepUps(
  learners: BlendedLearnerSummary[]
): number {
  return learners.reduce((sum, l) => sum + l.rigor_step_ups, 0);
}

export function getSupervisionSplit(payload: PublicCaseStudyPayload): {
  totalCount: number;
  flaggedCount: number;
  flaggedPct: number;
  autonomousCount: number;
  autonomousPct: number;
  medianReviewSeconds: number;
  post4WkLiftPts: number;
} {
  const totalCount = payload.blended_learner_summaries.length;
  const flaggedCount = payload.monitoring_checkins_feed.length;
  const autonomousCount = Math.max(0, totalCount - flaggedCount);
  const flaggedPct = totalCount > 0 ? Math.round((flaggedCount / totalCount) * 100) : 0;
  const autonomousPct = totalCount > 0 ? Math.max(0, 100 - flaggedPct) : 0;

  return {
    totalCount,
    flaggedCount,
    flaggedPct,
    autonomousCount,
    autonomousPct,
    medianReviewSeconds: payload.headline_metrics.median_weekly_monitoring_seconds,
    post4WkLiftPts: payload.headline_metrics.mean_post_checkin_4wk_lift_pts,
  };
}

export function formatTestimonialAttribution(t: ParentTestimonial): string {
  if (
    t.attribution_label.startsWith("Parent of a ") &&
    t.attribution_label.includes("Learner •") &&
    t.attribution_label.endsWith("Pathway")
  ) {
    return t.attribution_label;
  }
  const normalizedBand =
    t.developmental_band_label === "Grades 3–8" ||
    t.developmental_band_label.includes("Multi")
      ? "Multi-Grade"
      : t.developmental_band_label;
  return `Parent of a ${normalizedBand} Learner • ${t.learning_profile} Pathway`;
}

export function getTestimonialProvenanceState(
  testimonials: ParentTestimonial[]
): {
  isAllVerifiedConsent: boolean;
  badgeLabel: string;
  bannerText: string;
} {
  const hasAnyPreview = testimonials.some(
    (t) => t.verification_status === "COMPOSITE_PILOT_FEEDBACK_PREVIEW"
  );

  if (!hasAnyPreview && testimonials.length > 0) {
    const verifiedText =
      "De-identified verbatim parent feedback • Guardian written consent on file (PII redacted).";
    return {
      isAllVerifiedConsent: true,
      badgeLabel: verifiedText,
      bannerText: verifiedText,
    };
  }

  return {
    isAllVerifiedConsent: false,
    badgeLabel: "Representative Pilot Feedback Preview • PII Redacted",
    bannerText:
      "Representative de-identified parent feedback themes synthesized from pilot check-in notes; signed verbatim guardian releases available in NDA data room.",
  };
}

export function getTestimonialsForProfile(
  testimonials: ParentTestimonial[],
  selectedProfile: string
): ParentTestimonial[] {
  if (!selectedProfile || selectedProfile === "ALL") {
    return testimonials;
  }
  return testimonials.filter((t) => t.learning_profile === selectedProfile);
}

export function getSpotlightTestimonialForLearner(
  testimonials: ParentTestimonial[],
  learner: BlendedLearnerSummary
): ParentTestimonial | undefined {
  const matches = testimonials.filter(
    (t) => t.learning_profile === learner.learning_profile
  );
  if (matches.length === 0) return testimonials[0];
  return matches.find((t) => !t.is_supervision_spotlight) ?? matches[0];
}

export function getSupervisionSpotlightTestimonial(
  testimonials: ParentTestimonial[]
): ParentTestimonial | undefined {
  return (
    testimonials.find((t) => t.is_supervision_spotlight) ??
    testimonials.find((t) => /Sub-Minute|Parent/i.test(t.outcome_theme)) ??
    testimonials[0]
  );
}

export function buildDealRoomSummaryText(
  payload: PublicCaseStudyPayload,
  ndaPartnerMode: boolean
): string {
  const {
    headline_metrics: hm,
    before_after_cohort_overview: ov,
    pilot_footprint_summary_cards: cards,
    parent_testimonials: testimonials,
  } = payload;
  const sup = getSupervisionSplit(payload);
  const totalStepUps = getTotalRigorStepUps(payload.blended_learner_summaries);
  const channel3Name = ndaPartnerMode
    ? "Rewired for Autism Cohort Pilot"
    : cards[2]?.segment_title ?? "Specialist Neurodiverse Partner Cohort";
  const featuredQuote =
    testimonials.find((t) => !t.is_supervision_spotlight) ?? testimonials[0];

  const lines = [
    `AIVO Learning — 12-Week Multi-Site Efficacy Summary (N=${hm.total_learners}, k>=5 FERPA Verified)`,
    `- Unassisted Grade Mastery: ${ov.before_mastery_mean} -> ${ov.after_mastery_mean} pts (+${hm.mean_grade_mastery_lift_pts} pts lift; ${hm.learners_with_significant_gain_pct}% gained >= +11 pts)`,
    `- Grade-Level Gap Closed: ${ov.before_gle_gap_mean} -> ${ov.after_gle_gap_mean} GLE (+${hm.mean_gle_closed} GLE)`,
    `- Independent Task Completion: ${ov.before_completion_pct_mean}% -> ${ov.after_completion_pct_mean}% (+${Number((ov.after_completion_pct_mean - ov.before_completion_pct_mean).toFixed(1))} pp)`,
    `- Scaffolding Taper: ${ov.before_scaffolding_gle_mean} -> ${ov.after_scaffolding_gle_mean} GLE (${totalStepUps} cumulative 0.50-GLE rigor step-ups across ${TOTAL_DOMAIN_TRACKS} tracks)`,
    `- Exception-Based Adult Supervision: ${sup.autonomousCount}/${sup.totalCount} (${sup.autonomousPct}%) autonomous; ${sup.flaggedCount} (${sup.flaggedPct}%) Wk 5 flags resolved in ${sup.medianReviewSeconds}s median (+${sup.post4WkLiftPts} pts 4-wk lift)`,
    `- Channels: ${cards[0]?.segment_title} (n=${cards[0]?.learners_count}: ${cards[0]?.before_mastery_mean}->${cards[0]?.after_mastery_mean}), ${cards[1]?.segment_title} (n=${cards[1]?.learners_count}: ${cards[1]?.before_mastery_mean}->${cards[1]?.after_mastery_mean}), ${channel3Name} (n=${cards[2]?.learners_count}: ${cards[2]?.before_mastery_mean}->${cards[2]?.after_mastery_mean})`,
  ];

  if (featuredQuote) {
    lines.push(
      `- Pathway Parent Perspective (${featuredQuote.verification_status === "COMPOSITE_PILOT_FEEDBACK_PREVIEW" ? "Pilot Feedback Theme" : "Guardian Release"}): "${featuredQuote.redacted_quote}" — ${formatTestimonialAttribution(featuredQuote)}`
    );
  }

  return lines.join("\n");
}
