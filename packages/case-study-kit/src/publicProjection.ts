/**
 * Strict server-only public projection for `/testimonials`, `/case-study`,
 * and native mobile Family Experiences.
 *
 * Security & privacy boundary (01_Web_Frontend.md #5–6, 03_Backend_and_Entitlements.md #6):
 *   - NEVER serializes `blended_learner_summaries` (47 individual rows),
 *     `monitoring_checkins_feed` (13 event rows), `consent_record_hash`,
 *     diagnostic-profile-to-quote joins, NDA partner names, or operator actions.
 *   - Treats testimonial origin (`PILOT_PARENT_TESTIMONIAL`) separately from
 *     channel permissions (`permitted_channels`) and per-excerpt withdrawal
 *     (`withdrawnIds`).
 *   - Gives modeled chart graphics their own explicit `evidenceType`
 *     (`modeled_digital_twin_illustration`) and omits the incompatible
 *     scaffolding scale from the 12-week line chart.
 */

import rawPayload from "../data/public_case_study_payload.json";
import {
  assertPublicPayloadSafety,
  type PublicCaseStudyPayload,
  type TestimonialChannel,
  type TestimonialSource,
} from "./types";

export type PublicExperienceChannel = Extract<
  TestimonialChannel,
  "web_testimonials" | "web_case_study" | "web_pricing" | "mobile_experiences"
>;

export interface PublicPilotTestimonial {
  id: string;
  theme: string;
  quote: string;
  /** Broad approved public attribution (never reveals grade band, diagnosis, or learner ID). */
  attribution: string;
  source: TestimonialSource;
  /** FTC endorsement disclosure when applicable (null if no material connection). */
  materialConnectionDisclosure: string | null;
}

export interface ModeledWeeklyPoint {
  week: number;
  independentMasteryPoints: number;
  assistedAccuracyPct: number;
}

export interface ModeledDomainPoint {
  key: string;
  label: string;
  week1Points: number;
  week12Points: number;
}

export interface PublicModeledReportingExample {
  heading: string;
  evidenceType: "modeled_digital_twin_illustration";
  disclosure: string;
  weeklyReporting: {
    title: string;
    caption: string;
    badgeLabel: string;
    units: {
      independentMastery: string;
      assistedAccuracy: string;
    };
    points: ModeledWeeklyPoint[];
  };
  domainComparison: {
    title: string;
    caption: string;
    badgeLabel: string;
    unit: string;
    domains: ModeledDomainPoint[];
  };
}

export interface PublicFamilyExperiencesProjection {
  version: string;
  channel: PublicExperienceChannel;
  heading: string;
  intro: string;
  testimonialSourceLabel: string;
  testimonials: PublicPilotTestimonial[];
  /** True when no excerpt is currently permitted/active on this channel. */
  fallbackToReportingExample: boolean;
  reportingExample: PublicModeledReportingExample;
}

const DOMAIN_PUBLIC_LABELS: Record<string, string> = {
  ELA: "English language arts",
  Math: "Mathematics",
  Science: "Science",
  SEL: "Social-emotional learning",
  Speech_Fluency: "Speech fluency",
};

const PUBLIC_PROJECTION_VERSION = "2026-11-20.1";

/**
 * Build the minimal, allowlisted public projection for a specific publication
 * channel. Callers may pass `withdrawnIds` (e.g. from editorial config/env)
 * so withdrawing one excerpt removes ONLY that excerpt from the channel while
 * retaining the remaining eligible parent accounts.
 */
export function getPublicFamilyExperiencesProjection(options: {
  channel: PublicExperienceChannel;
  withdrawnIds?: readonly string[];
}): PublicFamilyExperiencesProjection {
  const payload = rawPayload as unknown as PublicCaseStudyPayload;
  assertPublicPayloadSafety(payload);

  const withdrawn = new Set((options.withdrawnIds ?? []).map((id) => id.trim().toUpperCase()));

  const testimonials: PublicPilotTestimonial[] = payload.parent_testimonials
    .filter((t) => {
      if (withdrawn.has(t.testimonial_id.toUpperCase())) return false;
      const permitted = t.permitted_channels ?? [
        "web_testimonials",
        "web_case_study",
        "mobile_experiences",
      ];
      return permitted.includes(options.channel);
    })
    .map((t) => ({
      id: t.testimonial_id,
      theme: t.outcome_theme,
      quote: t.redacted_quote,
      attribution: "Parent in the Aivo pilot",
      source: t.testimonial_source ?? "PILOT_PARENT_TESTIMONIAL",
      materialConnectionDisclosure: null,
    }));

  const weeklyPoints: ModeledWeeklyPoint[] = payload.cohort_weekly_trajectory.map((w) => ({
    week: w.pilot_week,
    independentMasteryPoints: w.mean_grade_mastery,
    assistedAccuracyPct: w.mean_assisted_accuracy,
  }));

  const domains: ModeledDomainPoint[] = payload.domain_lift_comparison.map((d) => ({
    key: d.domain,
    label: DOMAIN_PUBLIC_LABELS[d.domain] ?? d.domain,
    week1Points: d.before_mastery,
    week12Points: d.after_mastery,
  }));

  return {
    version: PUBLIC_PROJECTION_VERSION,
    channel: options.channel,
    heading: "Family experiences with Aivo",
    intro:
      "Parents who took part in the Aivo pilot share what homework and learning looked like at home. Identifying details have been removed.",
    testimonialSourceLabel: "De-identified pilot parent testimonials",
    testimonials,
    fallbackToReportingExample: testimonials.length === 0,
    reportingExample: {
      heading: "How Aivo shows learning progress",
      evidenceType: "modeled_digital_twin_illustration",
      disclosure:
        "Modeled reporting example. These graphics use digital-twin data calibrated to pilot summaries (47 modeled profiles, 12 weeks) to illustrate the reporting format, not measured outcomes for individual children.",
      weeklyReporting: {
        title: "Independent work and work with help",
        caption:
          "Illustrative digital-twin data, 12 weeks. The solid line follows the modeled independent mastery score on a 100-point scale. The dashed line shows accuracy on assisted attempts as a percentage. Read each over time.",
        badgeLabel: "Illustration • Calibrated digital-twin data",
        units: {
          independentMastery: "Mastery score (points, 0–100 scale)",
          assistedAccuracy: "Assisted accuracy (%)",
        },
        points: weeklyPoints,
      },
      domainComparison: {
        title: "Five learning areas at the start and end",
        caption:
          "Illustrative digital-twin data, 47 modeled profiles. Each row compares the configured learning-area mean in week 1 and week 12. These example scores demonstrate the reporting format.",
        badgeLabel: "Digital-twin illustration • Week 1 vs Week 12",
        unit: "Mastery score (points, 0–100 scale)",
        domains,
      },
    },
  };
}

const FORBIDDEN_PUBLIC_LEAK_PATTERNS: ReadonlyArray<{ label: string; re: RegExp }> = [
  { label: "learner_id", re: /\bLRN-[0-9A-F]{4}\b/ },
  { label: "consent_record_hash", re: /consent_record_hash|preview-sha256|release-sha256/i },
  { label: "blended_learner_summaries", re: /blended_learner_summaries/ },
  { label: "monitoring_checkins_feed", re: /monitoring_checkins_feed/ },
  { label: "nda_partner_name", re: /Rewired for Autism/i },
  { label: "diagnostic_profile_join", re: /Autism Spectrum & Sensory|Dyslexia & Reading SLD|Dyscalculia SLD/i },
  { label: "scaffolding_series_leak", re: /mean_scaffolding_gle|rigor_step_ups/ },
];

/**
 * Runtime/test boundary assertion guaranteeing no individual learner rows,
 * consent hashes, diagnostic profile joins, or private partner names ever
 * enter a serialized public response.
 */
export function assertNoPrivateEvidenceLeak(serializedPayload: string): void {
  for (const rule of FORBIDDEN_PUBLIC_LEAK_PATTERNS) {
    if (rule.re.test(serializedPayload)) {
      throw new Error(`Public Evidence Boundary Violation: detected ${rule.label} in serialized output`);
    }
  }
}
