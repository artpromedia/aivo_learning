/**
 * AIVO Evidence Program — the metric catalogue (EVIDENCE-METRICS-SPEC M1-M20).
 *
 * Every metric is declared as DATA: its source plane, numerator/denominator,
 * exclusions, threshold, owner, corrective action, evidence-channel rule,
 * minimum evidence and — critically — its AUTHORITY: whether it is grounded in
 * a server-confirmed outcome, a client UX signal, the adult funnel, or a
 * governed store. A metric whose authority is `server_confirmed` can never be
 * satisfied by a client event (see events.ts / aggregate.ts).
 *
 * This catalogue is the single source the dashboards, the data dictionary and
 * the PMF scorecard all read, so a metric definition can never drift between
 * "what the dashboard shows" and "what the spec says".
 */

/** The six PMF gates plus the two out-of-gate metric families. */
export const METRIC_GATES = ["G1", "G2", "G3", "G4", "G5", "G6", "focus", "instructional"] as const;
export type MetricGate = (typeof METRIC_GATES)[number];

/**
 * Where a metric's truth comes from. The mission's server-authority rule lives
 * here: `server_confirmed` metrics count only outbox-delivered outcomes.
 */
export const METRIC_AUTHORITIES = [
  "server_confirmed", // a settled server record (lesson_sessions, focus release verified, ...)
  "client_signal", // a learner-safe UX event; never an outcome, only behaviour
  "adult_funnel", // the anonymous adult activation plane (product-analytics)
  "governed_store", // an aggregation-only read of a governed store (mastery), never events
  "manual_evidence", // moderated observation / interview coding
] as const;
export type MetricAuthority = (typeof METRIC_AUTHORITIES)[number];

/** A threshold as structured data so a dashboard can render green/amber/red. */
export interface ThresholdSpec {
  /** `gte` = higher is better; `lte` = lower is better; `band` = within a range. */
  direction: "gte" | "lte" | "band" | "zero_tolerance";
  /** The pass value (fraction 0-1, or a count). For `band`, the max. */
  value: number;
  /** For `band`, the lower bound. */
  min?: number;
  /** True when the bar must hold in EVERY reported cohort cell, not on average. */
  perCell: boolean;
  /** Human-readable restatement, for the dashboard methodology drawer. */
  note: string;
}

export interface MetricDefinition {
  /** Stable id, e.g. "M2". */
  id: string;
  /** Machine key, e.g. "first_meaningful_activity". */
  key: string;
  title: string;
  gate: MetricGate;
  authority: MetricAuthority;
  /** Source event names / outcome kinds / store names (documentation surface). */
  sources: readonly string[];
  numerator: string;
  denominator: string;
  exclusions: readonly string[];
  /** True when the metric MUST be reported per evidence channel, never merged. */
  evidenceChannelSplit: boolean;
  threshold: ThresholdSpec;
  minEvidenceWeeks: number;
  owner: string;
  correctiveAction: string;
  /** True when this metric segments by the six cohort dimensions. */
  cohortSegmented: boolean;
  /** True when a miss is release-blocking (severity 0/1 path), not just amber. */
  releaseBlocking: boolean;
}

const K_WEEKS = 4;

/**
 * The 20 metrics. IDs and thresholds are transcribed from
 * EVIDENCE-METRICS-SPEC.md; deviations are impossible without editing this
 * table, and the table is asserted complete/consistent by metrics.test.ts.
 */
export const METRICS: readonly MetricDefinition[] = [
  {
    id: "M1",
    key: "activation",
    title: "Activation",
    gate: "G1",
    authority: "adult_funnel",
    sources: ["activation_completed", "welcome_viewed", "app_opened"],
    numerator: "sessions reaching activation_completed",
    denominator: "app_opened sessions that reach welcome_viewed",
    exclusions: ["internal/test builds", "restore flows"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.55, perCell: false, note: "≥55% activation" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Growth PM",
    correctiveAction: "funnel-step drill; fix the worst step; re-measure 2 weeks",
    cohortSegmented: false,
    releaseBlocking: false,
  },
  {
    id: "M2",
    key: "first_meaningful_activity",
    title: "First meaningful learning activity",
    gate: "G1",
    authority: "server_confirmed",
    sources: ["lesson_completed", "baseline_finalized", "assessment_submitted"],
    numerator: "first sessions with ≥1 confirmed lesson/baseline/homework completion",
    denominator: "first learner sessions",
    exclusions: ["sessions < 2 min", "entry=focus forced sessions"],
    evidenceChannelSplit: false,
    threshold: {
      direction: "gte",
      value: 0.7,
      min: 0.5,
      perCell: true,
      note: "≥70% overall; ≥50% in every profile cell incl. pre_symbolic",
    },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learning PM",
    correctiveAction: "per-profile first-session audit vs moderated notes; fix onboarding, not the learner",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M3",
    key: "first_session_adult_rescue",
    title: "First-session adult rescue",
    gate: "G1",
    authority: "client_signal",
    sources: ["adult_rescue"],
    numerator: "first sessions with ≥1 rescue",
    denominator: "first learner sessions",
    exclusions: ["trigger=technical (separate defect rate)", "adult_launched co-play"],
    evidenceChannelSplit: false,
    threshold: { direction: "lte", value: 0.25, min: 0.4, perCell: true, note: "≤25% overall, ≤40% any profile cell" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Research lead",
    correctiveAction: "rescue-trigger distribution + moderated replication of top trigger; design fix before recruiting more of that cohort",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M4",
    key: "time_to_first_success",
    title: "Time to first successful response",
    gate: "G1",
    authority: "client_signal",
    sources: ["first_success", "response_submitted"],
    numerator: "median first_success latency bucket",
    denominator: "first sessions with ≥1 response_submitted",
    exclusions: ["sessions with zero response opportunities (explainer-only)"],
    evidenceChannelSplit: false,
    threshold: { direction: "lte", value: 4, perCell: true, note: "median ≤ lt_5m bucket per profile cell" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learning PM",
    correctiveAction: "review first item difficulty vs adaptive-baseline priors; ship easier first item per cell",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M5",
    key: "lesson_completion",
    title: "Lesson completion",
    gate: "G1",
    authority: "server_confirmed",
    sources: ["lesson_completed", "lesson_started"],
    numerator: "confirmed completions",
    denominator: "lesson starts (dedupe on activity instance)",
    exclusions: ["resumed activities count once", "crash-terminated (tracked as defect rate)"],
    evidenceChannelSplit: true,
    threshold: { direction: "gte", value: 0.65, perCell: true, note: "≥65% per profile cell, reported per evidence channel" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learning PM",
    correctiveAction: "abandonment-point analysis (atStep); content-length review for the affected cell",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M6",
    key: "lesson_abandonment",
    title: "Lesson abandonment",
    gate: "G1",
    authority: "client_signal",
    sources: ["lesson_abandoned", "lesson_started", "break_started"],
    numerator: "abandons at afterBucket<lt_2m (bounce) and ≥lt_2m (fatigue), separately",
    denominator: "lesson starts",
    exclusions: ["abandons followed by break + resume (reclassified as break)"],
    evidenceChannelSplit: false,
    threshold: { direction: "lte", value: 0.25, min: 0.1, perCell: true, note: "bounce ≤10%; fatigue ≤25%" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learning PM",
    correctiveAction: "bounce: first-screen audit; fatigue: length/pacing review",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M7",
    key: "repeated_error_loops",
    title: "Repeated-error loops",
    gate: "G1",
    authority: "client_signal",
    sources: ["repeated_error_loop"],
    numerator: "loops with exitPath ∈ {abandoned, adult_rescue} (bad exits)",
    denominator: "all loops",
    exclusions: [],
    evidenceChannelSplit: false,
    threshold: { direction: "lte", value: 0.3, perCell: false, note: "bad-exit share ≤30%; loops per lesson ≤0.5 median" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Adaptive/Intelligence eng",
    correctiveAction: "hint-ladder trigger timing + difficulty-adjustment latency fix",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M8",
    key: "help_use",
    title: "Help use (capability metric)",
    gate: "G1",
    authority: "client_signal",
    sources: ["support_shown", "support_used"],
    numerator: "A findability: foundVia=persistent_button / all; B efficacy: outcome=continued / resolved",
    denominator: "help opened (A); help resolved (B)",
    exclusions: ["foundVia=adult from findability numerator"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.8, min: 0.7, perCell: false, note: "findability ≥80%; efficacy ≥70%" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learner-UX lead",
    correctiveAction: "help affordance visibility per profile; hint content review per subject",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M9",
    key: "break_use",
    title: "Break use (capability metric)",
    gate: "G3",
    authority: "client_signal",
    sources: ["break_started", "break_requested"],
    numerator: "sessions ≥15m with ≥1 learner-initiated break available-and-used",
    denominator: "sessions ≥15 min",
    exclusions: ["Focus-mandated breaks"],
    evidenceChannelSplit: false,
    threshold: { direction: "lte", value: 0.5, perCell: false, note: "product-suggested ≤50% of all breaks; success = available and honored" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learner-UX lead",
    correctiveAction: "break affordance prominence per profile (esp. non_verbal/AAC persistent tray)",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M10",
    key: "successful_return_from_break",
    title: "Successful return from break",
    gate: "G3",
    authority: "client_signal",
    sources: ["break_completed", "break_returned"],
    numerator: "returned_to_activity ∪ new_activity",
    denominator: "break_ended",
    exclusions: ["breaks in the session's final 2 min"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.75, perCell: false, note: "≥75%; session_ended after break never coded as failure" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Learner-UX lead",
    correctiveAction: "return-path design review (does the return screen re-orient?)",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M11",
    key: "resume_success",
    title: "Resume success",
    gate: "G1",
    authority: "client_signal",
    sources: ["session_resumed", "resume_failed"],
    numerator: "resumed",
    denominator: "resumed + failed",
    exclusions: ["gapBucket ≥ gte_7d reported separately (state legitimately expires)"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.95, perCell: false, note: "≥95% under 7 days" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Platform eng",
    correctiveAction: "resume-state defect triage (severity 2 by rubric)",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M12",
    key: "recommendation_acceptance",
    title: "Recommendation acceptance / why-this coverage",
    gate: "G5",
    authority: "client_signal",
    sources: ["recommendation_reason_shown", "recommendation_accepted", "recommendation_rejected"],
    numerator: "accepted / shown; and reasonShown=yes share",
    denominator: "shown",
    exclusions: ["source=assigned (teacher assignments aren't recommendations)"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.6, min: 0.95, perCell: false, note: "acceptance ≥60%; why-this coverage ≥95%" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Intelligence PM",
    correctiveAction: "recommendation relevance review per subject × profile; explanation coverage gap = defect",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M13",
    key: "interest_optout_honored",
    title: "Interest fatigue & opt-out honoring",
    gate: "G3",
    authority: "client_signal",
    sources: ["interest_opt_out"],
    numerator: "opt-outs honored immediate",
    denominator: "all opt-outs",
    exclusions: [],
    evidenceChannelSplit: false,
    threshold: { direction: "zero_tolerance", value: 1, perCell: true, note: "honored-immediate = 100%; any not_honored is severity-1" },
    minEvidenceWeeks: 0,
    owner: "Intelligence PM",
    correctiveAction: "opt-out honoring is release-blocking; fix before any growth work",
    cohortSegmented: true,
    releaseBlocking: true,
  },
  {
    id: "M14",
    key: "voluntary_return",
    title: "Voluntary return",
    gate: "G5",
    authority: "server_confirmed",
    sources: ["learner_session_started(entry=self)", "lesson_completed"],
    numerator: "learners with ≥1 self-entry return within 7 days (cohort-key aggregation)",
    denominator: "learners active in prior week",
    exclusions: ["entry ∈ {adult_launched, schedule, focus}"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.4, perCell: false, note: "≥40% weekly; measured only after ≥6 weeks" },
    minEvidenceWeeks: 6,
    owner: "Research lead",
    correctiveAction: "qualitative deep-dive per cell before ANY engagement-mechanic change (no streaks/guilt patterns)",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M15",
    key: "weekly_active_learning",
    title: "Weekly active learning",
    gate: "G5",
    authority: "server_confirmed",
    sources: ["lesson_completed"],
    numerator: "learners with ≥2 weeks having ≥1 confirmed completion in trailing 4",
    denominator: "activated learners",
    exclusions: ["school-context learners during school breaks (calendar table)"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.5, perCell: false, note: "≥50% home, ≥70% school" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Growth PM",
    correctiveAction: "segment split: activation problem (M1) vs return problem (M14); fix upstream first",
    cohortSegmented: true,
    releaseBlocking: false,
  },
  {
    id: "M16",
    key: "caregiver_renewal",
    title: "Caregiver retention / renewal intent",
    gate: "G6",
    authority: "server_confirmed",
    sources: ["subscriptions.renewals", "invoices.paid", "interview renewal-intent coding"],
    numerator: "renewals",
    denominator: "renewal-eligible accounts",
    exclusions: ["involuntary churn (payment failure) reported separately"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.7, perCell: false, note: "≥70% renewal; intent/behavior agree within 15 pts" },
    minEvidenceWeeks: 6,
    owner: "Growth PM",
    correctiveAction: "cancel-reason interviews (n≥10) within 2 weeks; value-communication vs product-value diagnosis",
    cohortSegmented: false,
    releaseBlocking: false,
  },
  {
    id: "M17",
    key: "teacher_adoption",
    title: "Teacher adoption",
    gate: "G6",
    authority: "server_confirmed",
    sources: ["seat-scoped assigned activity starts", "teacher dashboard usage"],
    numerator: "teachers assigning ≥1 activity/week",
    denominator: "teachers with active seats",
    exclusions: ["pilot-contract-mandated usage in first 2 weeks"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.6, perCell: false, note: "≥60% by week 6 of a school deployment" },
    minEvidenceWeeks: 6,
    owner: "Schools PM",
    correctiveAction: "teacher-workflow interviews; IEP-evidence usefulness audit",
    cohortSegmented: false,
    releaseBlocking: false,
  },
  {
    id: "M18",
    key: "seat_activation",
    title: "Seat activation",
    gate: "G6",
    authority: "server_confirmed",
    sources: ["seat_allocations", "learner_session_started"],
    numerator: "seats with ≥1 learner session",
    denominator: "provisioned seats",
    exclusions: ["seats provisioned <14 days ago"],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.75, perCell: false, note: "≥75% at 30 days" },
    minEvidenceWeeks: K_WEEKS,
    owner: "Schools PM",
    correctiveAction: "district onboarding audit: device management, roster import, teacher training (in that order)",
    cohortSegmented: false,
    releaseBlocking: false,
  },
  {
    id: "M19",
    key: "focus_safety_recovery",
    title: "Focus safety & recovery",
    gate: "focus",
    authority: "server_confirmed",
    sources: ["focus_engage", "focus_release", "focus_recovery", "focus_release_verified"],
    numerator: "A: exits honored within lt_30s / all exit requests; B: releases without ops escalation / all releases",
    denominator: "all exit requests (A); all releases (B)",
    exclusions: [],
    evidenceChannelSplit: false,
    threshold: { direction: "gte", value: 0.999, min: 0.99, perCell: false, note: "exit-honored ≥99.9%; recovery-without-escalation ≥99%; any unhonored exit = severity-0" },
    minEvidenceWeeks: 0,
    owner: "Focus eng lead",
    correctiveAction: "release-blocking; freeze Focus rollout tier until root-caused",
    cohortSegmented: true,
    releaseBlocking: true,
  },
  {
    id: "M20",
    key: "independent_mastery_movement",
    title: "Independent mastery movement",
    gate: "instructional",
    authority: "governed_store",
    sources: ["learner_skill_mastery (aggregation job only, never events)"],
    numerator: "learners with net-positive independent-channel pMastery movement on targeted skills over 6 weeks",
    denominator: "learners with ≥8 independent observations (nObs gate)",
    exclusions: ["accessBarrierCount-dominated windows", "safe_unknown until classified"],
    evidenceChannelSplit: true,
    threshold: { direction: "gte", value: 0.6, perCell: true, note: "≥60% of gated learners, per profile, independent channel" },
    minEvidenceWeeks: 6,
    owner: "Learning-science lead",
    correctiveAction: "content efficacy review per subject × profile; check DIF flags before concluding 'product doesn't teach'",
    cohortSegmented: true,
    releaseBlocking: false,
  },
] as const;

/** Lookup by id. Throws on an unknown id so a dashboard cannot silently show nothing. */
export function metricById(id: string): MetricDefinition {
  const m = METRICS.find((x) => x.id === id);
  if (!m) throw new Error(`unknown metric id: ${id}`);
  return m;
}

/** Every metric in a gate, in catalogue order. */
export function metricsForGate(gate: MetricGate): MetricDefinition[] {
  return METRICS.filter((m) => m.gate === gate);
}

/** The metrics whose miss is release-blocking (charter zero-tolerance paths). */
export function releaseBlockingMetrics(): MetricDefinition[] {
  return METRICS.filter((m) => m.releaseBlocking);
}
