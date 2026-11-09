/**
 * Shipped federal baseline compliance pack (`US` / `federal_baseline`).
 *
 * Encodes the IDEA-derived baseline as versioned DATA. It ships in `draft`
 * state and reaches `approved` ONLY through the legal-review gate with a
 * typed human name — the platform never ships a pre-approved pack, and no
 * screen may present this pack's existence as legal compliance.
 *
 * State/district packs OVERLAY this baseline (tighten-only); they never edit
 * it. Timeline day counts marked `stateConfigurable` are the federally
 * common defaults that many states override — a state pack replaces them by
 * shipping its own rule with the same ruleId.
 */

import type { TimelineRule } from "../timeline.js";

export interface RequiredSectionRule {
  ruleId: string;
  layer: "federal_baseline";
  section: string;
  /** Predicate key evaluated by the pack resolver (e.g. transition-age only). */
  appliesWhen?: string;
  severity: "blocking" | "required" | "advisory";
  description: string;
}

export interface RequiredRoleRule {
  ruleId: string;
  layer: "federal_baseline";
  meetingType: string;
  role: string;
  excusable: boolean;
  severity: "blocking" | "required";
  description: string;
}

export interface ConsentRule {
  ruleId: string;
  layer: "federal_baseline";
  consentKind: string;
  requiredBefore: string;
  severity: "blocking";
  description: string;
}

export interface PwnRequirementRule {
  ruleId: string;
  layer: "federal_baseline";
  requiredFields: string[];
  severity: "blocking";
  description: string;
}

export interface ProgressReportRule {
  ruleId: string;
  layer: "federal_baseline";
  description: string;
  severity: "required";
  /** At least as often as regular-education report cards, by default. */
  cadence: "with_report_cards" | "quarterly" | "trimester";
}

export const FEDERAL_BASELINE_PACK = {
  jurisdiction: "US",
  layer: "federal_baseline" as const,
  version: "1.0.0",
  state: "draft" as const,
  sourceAuthority: "IDEA Part B (20 U.S.C. §1400 et seq.; 34 C.F.R. Part 300)",
  sourceCitation: "34 C.F.R. §§300.101–300.324; §300.503; §300.320–300.328",
  applicableAges: { min: 3, max: 21 },
  transitionAgeDefault: 16, // stateConfigurable — many states use 14
  eligibilityCategories: [
    "autism",
    "deaf_blindness",
    "deafness",
    "emotional_disturbance",
    "hearing_impairment",
    "intellectual_disability",
    "multiple_disabilities",
    "orthopedic_impairment",
    "other_health_impairment",
    "specific_learning_disability",
    "speech_or_language_impairment",
    "traumatic_brain_injury",
    "visual_impairment",
    "developmental_delay",
  ],

  requiredSections: [
    { ruleId: "FB-SEC-PLAAFP", layer: "federal_baseline", section: "present_levels", severity: "blocking", description: "Present levels of academic achievement and functional performance, including how the disability affects involvement and progress in the general education curriculum." },
    { ruleId: "FB-SEC-GOALS", layer: "federal_baseline", section: "annual_goals", severity: "blocking", description: "Measurable annual goals, academic and functional." },
    { ruleId: "FB-SEC-OBJECTIVES", layer: "federal_baseline", section: "objectives", appliesWhen: "alternate_assessment", severity: "blocking", description: "Benchmarks or short-term objectives for learners taking alternate assessments aligned to alternate achievement standards." },
    { ruleId: "FB-SEC-MEASUREMENT", layer: "federal_baseline", section: "goal_measurement", severity: "blocking", description: "How progress toward each annual goal will be measured." },
    { ruleId: "FB-SEC-REPORTS", layer: "federal_baseline", section: "progress_report_schedule", severity: "blocking", description: "When periodic progress reports will be provided." },
    { ruleId: "FB-SEC-SPECIAL-ED", layer: "federal_baseline", section: "special_education_services", severity: "blocking", description: "Special education services based on peer-reviewed research to the extent practicable." },
    { ruleId: "FB-SEC-RELATED", layer: "federal_baseline", section: "related_services", severity: "required", description: "Related services required to benefit from special education." },
    { ruleId: "FB-SEC-AIDS", layer: "federal_baseline", section: "supplementary_aids", severity: "required", description: "Supplementary aids and services in regular classes and other settings." },
    { ruleId: "FB-SEC-PROGRAM-MODS", layer: "federal_baseline", section: "program_modifications", severity: "required", description: "Program modifications and supports for school personnel." },
    { ruleId: "FB-SEC-NONPARTICIPATION", layer: "federal_baseline", section: "lre_nonparticipation", severity: "blocking", description: "Explanation of the extent, if any, to which the learner will not participate with nondisabled peers (LRE)." },
    { ruleId: "FB-SEC-ASSESS-ACCOM", layer: "federal_baseline", section: "assessment_accommodations", severity: "blocking", description: "Individual accommodations necessary on state and district assessments." },
    { ruleId: "FB-SEC-ALT-ASSESS", layer: "federal_baseline", section: "alternate_assessment_rationale", appliesWhen: "alternate_assessment", severity: "blocking", description: "Why the learner cannot participate in the regular assessment and why the selected alternate assessment is appropriate." },
    { ruleId: "FB-SEC-SERVICE-DATES", layer: "federal_baseline", section: "service_projection", severity: "blocking", description: "Projected start date, frequency, location, and duration of services and modifications." },
    { ruleId: "FB-SEC-TRANSITION-ASSESS", layer: "federal_baseline", section: "transition_assessment", appliesWhen: "transition_age", severity: "blocking", description: "Age-appropriate transition assessments behind measurable postsecondary goals." },
    { ruleId: "FB-SEC-TRANSITION-GOALS", layer: "federal_baseline", section: "postsecondary_goals", appliesWhen: "transition_age", severity: "blocking", description: "Measurable postsecondary goals (training/education, employment, independent living where appropriate)." },
    { ruleId: "FB-SEC-TRANSITION-SERVICES", layer: "federal_baseline", section: "transition_services", appliesWhen: "transition_age", severity: "blocking", description: "Transition services, including courses of study, needed to reach postsecondary goals." },
    { ruleId: "FB-SEC-AOM", layer: "federal_baseline", section: "age_of_majority_notice", appliesWhen: "age_of_majority_window", severity: "blocking", description: "Notice of rights transferring at the age of majority, at least one year before." },
    { ruleId: "FB-SEC-FACTOR-BEHAVIOR", layer: "federal_baseline", section: "special_factor_behavior", severity: "required", description: "Behavior special factor: positive behavioral interventions and supports where behavior impedes learning." },
    { ruleId: "FB-SEC-FACTOR-LEP", layer: "federal_baseline", section: "special_factor_lep", severity: "required", description: "Language needs for learners with limited English proficiency." },
    { ruleId: "FB-SEC-FACTOR-BRAILLE", layer: "federal_baseline", section: "special_factor_braille", severity: "required", description: "Braille instruction consideration for blind/visually impaired learners." },
    { ruleId: "FB-SEC-FACTOR-COMM", layer: "federal_baseline", section: "special_factor_communication", severity: "required", description: "Communication needs; language and communication mode for deaf/hard-of-hearing learners." },
    { ruleId: "FB-SEC-FACTOR-AT", layer: "federal_baseline", section: "special_factor_at", severity: "required", description: "Assistive technology devices and services consideration." },
  ] satisfies RequiredSectionRule[],

  requiredRoles: [
    { ruleId: "FB-ROLE-PARENT", layer: "federal_baseline", meetingType: "*", role: "parent_guardian", excusable: false, severity: "blocking", description: "Parent/guardian participation, with documented attempts when unreachable." },
    { ruleId: "FB-ROLE-GENED", layer: "federal_baseline", meetingType: "*", role: "general_education_teacher", excusable: true, severity: "blocking", description: "At least one regular-education teacher when the learner is or may be in regular education." },
    { ruleId: "FB-ROLE-SPED", layer: "federal_baseline", meetingType: "*", role: "special_education_teacher", excusable: true, severity: "blocking", description: "At least one special-education teacher or provider." },
    { ruleId: "FB-ROLE-LEA", layer: "federal_baseline", meetingType: "*", role: "lea_representative", excusable: true, severity: "blocking", description: "LEA representative qualified to supervise SDI and commit resources." },
    { ruleId: "FB-ROLE-INTERPRETER", layer: "federal_baseline", meetingType: "eligibility", role: "evaluation_interpreter", excusable: true, severity: "blocking", description: "Someone who can interpret the instructional implications of evaluation results." },
    { ruleId: "FB-ROLE-STUDENT-TRANSITION", layer: "federal_baseline", meetingType: "transition", role: "eligible_student", excusable: false, severity: "required", description: "The learner is invited whenever postsecondary goals are considered." },
  ] satisfies RequiredRoleRule[],

  consentRules: [
    { ruleId: "FB-CONSENT-EVAL", layer: "federal_baseline", consentKind: "initial_evaluation", requiredBefore: "evaluation_completed", severity: "blocking", description: "Informed parental consent before initial evaluation." },
    { ruleId: "FB-CONSENT-SERVICES", layer: "federal_baseline", consentKind: "initial_services", requiredBefore: "iep_activated", severity: "blocking", description: "Informed parental consent before initial provision of services." },
    { ruleId: "FB-CONSENT-REEVAL", layer: "federal_baseline", consentKind: "reevaluation", requiredBefore: "reevaluation", severity: "blocking", description: "Parental consent for reevaluation unless documented attempts failed." },
  ] satisfies ConsentRule[],

  timelineRules: [
    { ruleId: "FB-TL-EVAL-60", layer: "federal_baseline", description: "Initial evaluation completed within 60 days of consent (state-configurable).", startEvent: "consent_received", dueEvent: "evaluation_completed", days: 60, calendar: "calendar", severity: "blocking" },
    { ruleId: "FB-TL-IEP-30", layer: "federal_baseline", description: "IEP meeting within 30 days of eligibility determination.", startEvent: "eligibility_decision_recorded", dueEvent: "initial_iep_meeting", days: 30, calendar: "calendar", severity: "blocking" },
    { ruleId: "FB-TL-ANNUAL", layer: "federal_baseline", description: "IEP reviewed at least annually.", startEvent: "iep_activated", dueEvent: "annual_review", days: 365, calendar: "calendar", severity: "blocking" },
    { ruleId: "FB-TL-REEVAL", layer: "federal_baseline", description: "Reevaluation at least every three years unless waived in writing.", startEvent: "eligibility_decision_recorded", dueEvent: "reevaluation", days: 1095, calendar: "calendar", severity: "required" },
    { ruleId: "FB-TL-TRANSFER", layer: "federal_baseline", description: "Comparable services on transfer, then adoption or a new IEP within a reasonable period (state-configurable; 30-day default).", startEvent: "transfer_in", dueEvent: "iep_activated", days: 30, calendar: "calendar", severity: "required" },
    { ruleId: "FB-TL-MDR-10", layer: "federal_baseline", description: "Manifestation determination within 10 school days of a disciplinary change of placement.", startEvent: "discipline_event", dueEvent: "manifestation_determination", days: 10, calendar: "school", severity: "blocking" },
  ] satisfies TimelineRule[],

  pwnRequirements: {
    ruleId: "FB-PWN-CONTENT",
    layer: "federal_baseline",
    requiredFields: [
      "action.description",
      "explanation",
      "evidenceReliedUpon",
      "proceduralSafeguardsStatement",
      "assistanceResources",
      "optionsConsidered",
      "issuingAgency",
      "language",
      "authorId",
      "reviewerId",
      "reviewerCountersignedAt",
    ],
    severity: "blocking",
    description: "PWN content requirements (34 C.F.R. §300.503(b)) plus reviewer countersign; a required empty field blocks issuance.",
  } satisfies PwnRequirementRule,

  progressReports: {
    ruleId: "FB-REPORTS-CADENCE",
    layer: "federal_baseline",
    description: "Periodic progress reports on annual-goal progress, at least as often as regular report cards (default policy).",
    severity: "required",
    cadence: "with_report_cards",
  } satisfies ProgressReportRule,

  /** Legal review gate: empty until a named human approves this pack. */
  legalReview: null as null | {
    approverName: string;
    approverRole: string;
    approvedAt: string;
    sourceDocuments: string[];
    effectiveStart: string;
    effectiveEnd?: string;
    limitations: string;
  },
} as const;

export type FederalBaselinePack = typeof FEDERAL_BASELINE_PACK;
