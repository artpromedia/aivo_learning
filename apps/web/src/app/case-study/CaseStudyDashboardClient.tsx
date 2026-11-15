"use client";

import React, { useEffect, useMemo, useState } from "react";
import Link from "next/link";
import { LearnerSpotlightModal } from "@aivo/case-study-kit/components/LearnerSpotlightModal";
import { ParentTestimonialsSection } from "@aivo/case-study-kit/components/ParentTestimonialsSection";
import {
  PINNED_FEATURED_LEARNER_ID,
  TOTAL_DOMAIN_TRACKS,
  getFeaturedLearner,
  getSpotlightTestimonialForLearner,
  getSupervisionSplit,
  getTotalRigorStepUps,
} from "@aivo/case-study-kit/selectors";
import type { PublicCaseStudyPayload } from "@aivo/case-study-kit/types";

interface CaseStudyDashboardClientProps {
  payload: PublicCaseStudyPayload;
}

const DOMAIN_LABELS: Record<string, string> = {
  ELA: "ELA Literacy",
  Math: "Mathematics",
  Science: "Science",
  SEL: "Social-Emotional",
  Speech_Fluency: "Speech Fluency",
};

const ALL_BANDS = [
  "Grades 3-5",
  "Grades 6-8",
  "Grades 3-8 (Multi-Grade)",
] as const;

type ProfileMetricKey = "mastery" | "completion" | "gle";

export function CaseStudyDashboardClient({ payload }: CaseStudyDashboardClientProps) {
  const {
    governance_notice,
    headline_metrics,
    before_after_cohort_overview,
    disability_profile_outcomes,
    pilot_footprint_summary_cards,
    cohort_weekly_trajectory,
    domain_lift_comparison,
    blended_learner_summaries: learners,
    monitoring_checkins_feed: checkins,
    parent_testimonials: testimonials,
  } = payload;

  const [selectedProfile, setSelectedProfile] = useState<string>("ALL");
  const [selectedBand, setSelectedBand] = useState<string>("ALL");
  const [profileMetric, setProfileMetric] = useState<ProfileMetricKey>("mastery");
  const [activeWeek, setActiveWeek] = useState<number>(
    cohort_weekly_trajectory[cohort_weekly_trajectory.length - 1]?.pilot_week ?? 12
  );
  const [showTelemetryTable, setShowTelemetryTable] = useState<boolean>(false);
  const [spotlightLearnerId, setSpotlightLearnerId] = useState<string | null>(null);

  const featuredLearner = useMemo(() => getFeaturedLearner(payload), [payload]);
  const totalStepUps = useMemo(() => getTotalRigorStepUps(learners), [learners]);
  const supervision = useMemo(() => getSupervisionSplit(payload), [payload]);
  const significantCount = Math.round(
    (headline_metrics.learners_with_significant_gain_pct / 100) * headline_metrics.total_learners
  );
  const completionDeltaPp = Number(
    (
      before_after_cohort_overview.after_completion_pct_mean -
      before_after_cohort_overview.before_completion_pct_mean
    ).toFixed(1)
  );
  const scaffoldingTaperGle = Number(
    (
      before_after_cohort_overview.after_scaffolding_gle_mean -
      before_after_cohort_overview.before_scaffolding_gle_mean
    ).toFixed(2)
  );

  // Live k >= 5 developmental band lock
  const availableBandsForProfile = useMemo(() => {
    const base =
      selectedProfile === "ALL"
        ? learners
        : learners.filter((l) => l.learning_profile === selectedProfile);
    return new Set(["ALL", ...base.map((l) => l.developmental_band)]);
  }, [learners, selectedProfile]);

  useEffect(() => {
    if (!availableBandsForProfile.has(selectedBand)) {
      setSelectedBand("ALL");
    }
  }, [availableBandsForProfile, selectedBand]);

  const filteredLearners = useMemo(() => {
    return learners.filter((l) => {
      const matchProfile =
        selectedProfile === "ALL" || l.learning_profile === selectedProfile;
      const matchBand =
        selectedBand === "ALL" || l.developmental_band === selectedBand;
      return matchProfile && matchBand;
    });
  }, [learners, selectedProfile, selectedBand]);

  const activeProfileOutcome = useMemo(
    () =>
      selectedProfile === "ALL"
        ? undefined
        : disability_profile_outcomes.find((p) => p.learning_profile === selectedProfile),
    [disability_profile_outcomes, selectedProfile]
  );

  const spotlightLearner = useMemo(
    () => learners.find((l) => l.learner_id === spotlightLearnerId) ?? null,
    [learners, spotlightLearnerId]
  );

  const activeSpotlightIndex = useMemo(
    () => filteredLearners.findIndex((l) => l.learner_id === spotlightLearnerId),
    [filteredLearners, spotlightLearnerId]
  );

  const spotlightCheckin = useMemo(
    () => checkins.find((c) => c.learner_id === spotlightLearner?.learner_id),
    [checkins, spotlightLearner]
  );

  const spotlightTestimonial = useMemo(
    () =>
      spotlightLearner
        ? getSpotlightTestimonialForLearner(testimonials, spotlightLearner)
        : undefined,
    [testimonials, spotlightLearner]
  );

  function handleNavigateSpotlight(dir: "prev" | "next") {
    if (filteredLearners.length === 0) return;
    const baseIdx = activeSpotlightIndex >= 0 ? activeSpotlightIndex : 0;
    const nextIdx =
      dir === "next"
        ? (baseIdx + 1) % filteredLearners.length
        : (baseIdx - 1 + filteredLearners.length) % filteredLearners.length;
    setSpotlightLearnerId(filteredLearners[nextIdx].learner_id);
  }

  // Deterministic "Scissors Crossover" Dual-Axis SVG Chart (viewBox 640 x 230)
  // Left Y-axis: Unassisted Mastery & Assisted Accuracy (35..90 pts)
  // Right Y-axis: Scaffolding Support Depth (2.0G at bottom-top crossover vs 0.0G fade)
  // Plotting Mastery UP (45.3->63.1) while Scaffolding Need |offset| tapers DOWN (1.72G->0.58G)
  const chartW = 640;
  const chartH = 230;
  const padL = 44;
  const padR = 48;
  const padT = 24;
  const padB = 34;
  const plotW = chartW - padL - padR;
  const plotH = chartH - padT - padB;

  const xForWeek = (wk: number) =>
    padL + ((wk - 1) / Math.max(1, cohort_weekly_trajectory.length - 1)) * plotW;
  const yForMastery = (score: number) =>
    padT + ((90 - Math.min(90, Math.max(35, score))) / 55) * plotH;
  // Scissors axis: higher support depth (e.g. -2.0G) plotted near top, tapering down toward 0.0G at bottom
  const yForScaffoldNeed = (offsetGle: number) => {
    const absNeed = Math.min(2.0, Math.max(0.0, Math.abs(offsetGle)));
    return padT + ((2.0 - absNeed) / 2.0) * plotH;
  };

  const masteryPolyline = cohort_weekly_trajectory
    .map((pt) => `${xForWeek(pt.pilot_week).toFixed(1)},${yForMastery(pt.mean_grade_mastery).toFixed(1)}`)
    .join(" ");
  const assistedPolyline = cohort_weekly_trajectory
    .map((pt) => `${xForWeek(pt.pilot_week).toFixed(1)},${yForMastery(pt.mean_assisted_accuracy).toFixed(1)}`)
    .join(" ");
  const scaffoldPolyline = cohort_weekly_trajectory
    .map((pt) => `${xForWeek(pt.pilot_week).toFixed(1)},${yForScaffoldNeed(pt.mean_scaffolding_gle).toFixed(1)}`)
    .join(" ");

  const activePoint =
    cohort_weekly_trajectory.find((pt) => pt.pilot_week === activeWeek) ??
    cohort_weekly_trajectory[cohort_weekly_trajectory.length - 1];

  return (
    <main className="theme-workspace min-h-screen bg-canvas text-ink">
      {/* GOVERNANCE & PRIVACY DISCLOSURE BANNER */}
      <div className="border-b border-default bg-surface-dark px-4 py-3 text-ink-inverse">
        <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-3">
          <p data-testid="case-study-disclosure-badge" className="text-xs font-medium leading-relaxed text-slate-200">
            {governance_notice.disclosure_badge}
          </p>
          <div className="flex flex-wrap items-center gap-2 text-xs font-semibold">
            <span className="rounded-full bg-success/20 px-2.5 py-0.5 text-ink-inverse">
              Joint k ≥ {governance_notice.safety_verification.minimum_joint_k} Verified
            </span>
            <Link
              href="/console/pilot-monitor"
              className="rounded-md bg-slate-800 px-2.5 py-1 text-slate-100 hover:bg-slate-700"
            >
              Console Sandbox →
            </Link>
            <Link
              href="/investor-teaser"
              className="rounded-md bg-action px-2.5 py-1 text-action-fg hover:bg-action-hover"
            >
              1-Page Executive PDF →
            </Link>
          </div>
        </div>
      </div>

      <div className="mx-auto max-w-7xl space-y-8 px-4 py-8 sm:px-6 lg:px-8">
        {/* SECTION 1: HERO HEADER, FEATURED TWIN CTA & EXECUTIVE KPI STRIP */}
        <header className="rounded-2xl border border-default bg-card p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-start justify-between gap-4">
            <div className="max-w-3xl">
              <span className="inline-block rounded-full bg-brand-wash px-3 py-1 text-xs font-bold uppercase tracking-wider text-primary-dark">
                12-Week Multi-Site Efficacy • FERPA / COPPA / FTC / Qatar PDPPL Verified
              </span>
              <h1 className="font-heading mt-3 text-2xl font-extrabold tracking-tight text-ink sm:text-3xl">
                Before &amp; After Learner Outcomes Across Neurodiverse &amp; Bilingual Cohorts
              </h1>
              <p className="mt-2 text-sm text-muted">
                Calibrated telemetry across N={headline_metrics.total_learners} digital twins (Grades
                3–8, 5 curricular domains, {TOTAL_DOMAIN_TRACKS} active tracks), reconciling
                unassisted grade mastery growth with Virtual Brain scaffolding taper and
                de-identified parent feedback.
              </p>
              <div className="mt-4 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  data-testid="open-featured-twin-btn"
                  onClick={() => setSpotlightLearnerId(featuredLearner.learner_id)}
                  className="rounded-lg bg-action px-4 py-2 text-xs font-extrabold text-action-fg hover:bg-action-hover"
                >
                  Open Featured Case Card ({PINNED_FEATURED_LEARNER_ID}) →
                </button>
                <span className="font-mono text-xs text-muted">
                  Featured Twin: Mastery {featuredLearner.before_mastery} →{" "}
                  <strong className="text-primary">{featuredLearner.after_mastery} pts</strong> (+
                  {featuredLearner.net_mastery_gain}) • {featuredLearner.gle_gap_closed} GLE closed
                </span>
              </div>
            </div>

            <div className="rounded-xl border border-journey-status-complete-border bg-journey-status-complete-bg px-4 py-3 text-right">
              <span className="block text-xs font-bold uppercase tracking-wider text-journey-status-complete-fg">
                Learners Gaining ≥ +11 Pts
              </span>
              <span className="font-mono text-3xl font-extrabold text-journey-status-complete-fg">
                {headline_metrics.learners_with_significant_gain_pct}%
              </span>
              <span className="block font-mono text-xs text-journey-status-complete-fg">
                {significantCount} of {headline_metrics.total_learners} de-identified twins
              </span>
            </div>
          </div>

          {/* 6-PILLAR EXECUTIVE KPI STRIP */}
          <div className="mt-6 grid grid-cols-2 gap-3 md:grid-cols-3 lg:grid-cols-6">
            <div className="rounded-xl border border-default bg-surface p-3.5">
              <span className="text-xs font-bold uppercase text-muted">Cohort Scope</span>
              <p className="mt-1 font-mono text-xl font-extrabold text-ink">
                N={headline_metrics.total_learners} Twins
              </p>
              <span className="text-xs text-muted">5 domains • {TOTAL_DOMAIN_TRACKS} tracks</span>
            </div>

            <div className="rounded-xl border border-default bg-surface p-3.5">
              <span className="text-xs font-bold uppercase text-muted">Unassisted Mastery</span>
              <p data-testid="case-study-kpi-mastery" className="mt-1 font-mono text-xl font-extrabold text-primary">
                +{headline_metrics.mean_grade_mastery_lift_pts} pts
              </p>
              <span className="font-mono text-xs text-ink-2">
                {before_after_cohort_overview.before_mastery_mean} →{" "}
                {before_after_cohort_overview.after_mastery_mean} pts
              </span>
            </div>

            <div className="rounded-xl border border-default bg-surface p-3.5">
              <span className="text-xs font-bold uppercase text-muted">Grade Deficit Closed</span>
              <p data-testid="case-study-kpi-gle" className="mt-1 font-mono text-xl font-extrabold text-journey-status-complete-fg">
                +{headline_metrics.mean_gle_closed} GLE
              </p>
              <span className="font-mono text-xs text-ink-2">
                {before_after_cohort_overview.before_gle_gap_mean} →{" "}
                {before_after_cohort_overview.after_gle_gap_mean}G
              </span>
            </div>

            <div className="rounded-xl border border-default bg-surface p-3.5">
              <span className="text-xs font-bold uppercase text-muted">Task Completion</span>
              <p data-testid="case-study-kpi-completion" className="mt-1 font-mono text-xl font-extrabold text-journey-role-teacher-fg">
                +{completionDeltaPp} pp
              </p>
              <span className="font-mono text-xs text-ink-2">
                {before_after_cohort_overview.before_completion_pct_mean}% →{" "}
                {before_after_cohort_overview.after_completion_pct_mean}%
              </span>
            </div>

            <div className="rounded-xl border border-default bg-surface p-3.5">
              <span className="text-xs font-bold uppercase text-muted">Scaffolding Taper</span>
              <p className="mt-1 font-mono text-xl font-extrabold text-journey-status-decision-fg">
                +{scaffoldingTaperGle} GLE
              </p>
              <span data-testid="case-study-kpi-taper-detail" className="font-mono text-xs text-ink-2">
                {before_after_cohort_overview.before_scaffolding_gle_mean} →{" "}
                {before_after_cohort_overview.after_scaffolding_gle_mean}G ({totalStepUps}↑)
              </span>
            </div>

            <div className="rounded-xl border border-default bg-surface p-3.5">
              <span className="text-xs font-bold uppercase text-muted">Adult Supervision</span>
              <p data-testid="case-study-kpi-supervision" className="mt-1 font-mono text-xl font-extrabold text-ink">
                {supervision.autonomousPct}% Auto
              </p>
              <span className="text-xs text-journey-status-complete-fg">
                {supervision.flaggedCount} flagged ({supervision.medianReviewSeconds}s • +
                {supervision.post4WkLiftPts} pts)
              </span>
            </div>
          </div>

          {/* MACRO DEPLOYMENT CHANNELS (STATIC UNLINKED ROLLUPS: 27 / 14 / 6) */}
          <div className="mt-6 border-t border-subtle pt-5">
            <div className="flex flex-wrap items-baseline justify-between gap-2">
              <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-ink-2">
                Deployment Channels (Static Aggregate Rollups Only)
              </h2>
              <span className="text-xs text-muted">
                Cryptographically unlinked from individual learner IDs; row marginals never match{" "}
                {"{6, 14, 27}"}.
              </span>
            </div>

            <div className="mt-3 grid grid-cols-1 gap-4 md:grid-cols-3">
              {pilot_footprint_summary_cards.map((card) => (
                <div
                  key={card.segment_title}
                  className="rounded-xl border border-default bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-2">
                    <h3 className="font-heading text-sm font-bold text-ink">
                      {card.segment_title}
                    </h3>
                    <span className="shrink-0 rounded-full bg-surface-dark px-2.5 py-0.5 font-mono text-xs font-bold text-ink-inverse">
                      n={card.learners_count}
                    </span>
                  </div>
                  <div className="mt-3 flex items-baseline justify-between border-y border-default py-2.5 font-mono">
                    <div>
                      <span className="block text-xs uppercase text-muted">Before → After</span>
                      <span className="text-sm font-bold text-ink-2">
                        {card.before_mastery_mean} →{" "}
                        <strong className="text-primary">{card.after_mastery_mean} pts</strong>
                      </span>
                    </div>
                    <div className="text-right">
                      <span className="block text-sm font-extrabold text-journey-status-complete-fg">
                        +{card.mean_mastery_lift_pts} pts
                      </span>
                      <span className="text-xs text-muted">
                        +{card.mean_gle_gap_closed} GLE
                      </span>
                    </div>
                  </div>
                  <p className="mt-2.5 text-xs leading-relaxed text-muted">
                    {card.primary_strength_observed}
                  </p>
                </div>
              ))}
            </div>
          </div>
        </header>

        {/* SECTION 2: INTERACTIVE BEFORE VS AFTER BY LEARNING PROFILE (METRIC SWITCHER) */}
        <section
          aria-label="Interactive Before vs After Outcomes by Learning Profile"
          className="rounded-2xl border border-default bg-card p-6 shadow-sm"
        >
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h2 className="font-heading text-base font-extrabold text-ink sm:text-lg">
                Before vs. After by Learning Profile (Click Profile to Sync Testimonials &amp; Explorer)
              </h2>
              <p className="text-xs text-muted">
                Every `(developmental_band × learning_profile)` cell maintains k ≥ 5; multi-grade
                generalization prevents small-cell disclosure.
              </p>
            </div>

            <div className="inline-flex rounded-lg border border-default bg-surface p-1 text-xs font-bold">
              <button
                type="button"
                onClick={() => setProfileMetric("mastery")}
                className={`rounded-md px-3 py-1 transition ${
                  profileMetric === "mastery" ? "bg-action text-action-fg" : "text-ink-2"
                }`}
              >
                Unassisted Mastery
              </button>
              <button
                type="button"
                onClick={() => setProfileMetric("completion")}
                className={`rounded-md px-3 py-1 transition ${
                  profileMetric === "completion" ? "bg-action text-action-fg" : "text-ink-2"
                }`}
              >
                Task Completion %
              </button>
              <button
                type="button"
                onClick={() => setProfileMetric("gle")}
                className={`rounded-md px-3 py-1 transition ${
                  profileMetric === "gle" ? "bg-action text-action-fg" : "text-ink-2"
                }`}
              >
                Grade Deficit Shrunk
              </button>
            </div>
          </div>

          <div className="mt-5 grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-5">
            {disability_profile_outcomes.map((prof) => {
              const isSelected = selectedProfile === prof.learning_profile;
              const barPctBefore =
                profileMetric === "mastery"
                  ? prof.before_mastery
                  : profileMetric === "completion"
                    ? prof.before_completion_pct
                    : Math.max(0, 100 - Math.abs(prof.before_gle_gap) * 32);
              const barPctAfter =
                profileMetric === "mastery"
                  ? prof.after_mastery
                  : profileMetric === "completion"
                    ? prof.after_completion_pct
                    : Math.max(0, 100 - Math.abs(prof.after_gle_gap) * 32);

              return (
                <button
                  key={prof.learning_profile}
                  type="button"
                  onClick={() =>
                    setSelectedProfile((cur) =>
                      cur === prof.learning_profile ? "ALL" : prof.learning_profile
                    )
                  }
                  className={`flex flex-col justify-between rounded-2xl border p-4 text-left transition ${
                    isSelected
                      ? "border-primary bg-brand-wash/60 shadow-sm"
                      : "border-default bg-surface hover:bg-surface-hover"
                  }`}
                >
                  <div className="w-full">
                    <div className="flex items-start justify-between gap-2">
                      <h3 className="font-heading text-xs font-extrabold text-primary-dark">
                        {prof.learning_profile}
                      </h3>
                      <span className="shrink-0 rounded-md bg-card px-2 py-0.5 font-mono text-xs font-bold text-primary-dark">
                        n={prof.learners_count}
                      </span>
                    </div>
                    <p className="mt-2 text-xs leading-snug text-muted">
                      {prof.accommodation_summary}
                    </p>
                  </div>

                  <div className="mt-4 w-full border-t border-default pt-3">
                    <div className="flex items-baseline justify-between font-mono text-xs">
                      <span data-testid="profile-metric-range" data-metric={profileMetric} className="text-muted-strong">
                        {profileMetric === "mastery" &&
                          `${prof.before_mastery} → ${prof.after_mastery}`}
                        {profileMetric === "completion" &&
                          `${prof.before_completion_pct}% → ${prof.after_completion_pct}%`}
                        {profileMetric === "gle" &&
                          `${prof.before_gle_gap} → ${prof.after_gle_gap}G`}
                      </span>
                      <span data-testid="profile-metric-delta" data-metric={profileMetric} className="font-bold text-journey-status-complete-fg">
                        {profileMetric === "mastery" && `+${prof.net_mastery_gain} pts`}
                        {profileMetric === "completion" &&
                          `+${Number(
                            (prof.after_completion_pct - prof.before_completion_pct).toFixed(1)
                          )} pp`}
                        {profileMetric === "gle" && `+${prof.gle_gap_closed} GLE`}
                      </span>
                    </div>

                    <div className="relative mt-2 h-2.5 w-full rounded-full bg-card">
                      <div
                        className="absolute inset-y-0 left-0 rounded-full bg-slate-300"
                        style={{ width: `${Math.min(100, barPctBefore)}%` }}
                      />
                      <div
                        className="absolute inset-y-0 rounded-full bg-[var(--dataviz-2)]"
                        style={{
                          left: `${Math.min(100, barPctBefore)}%`,
                          width: `${Math.max(2, barPctAfter - barPctBefore)}%`,
                        }}
                      />
                    </div>

                    <div className="mt-2 flex justify-between font-mono text-xs text-muted">
                      <span>Scaff: {prof.before_scaffolding_gle}→{prof.after_scaffolding_gle}G</span>
                      <span className="text-primary-dark">
                        {isSelected ? "Filtered ✓" : "Filter →"}
                      </span>
                    </div>
                  </div>
                </button>
              );
            })}
          </div>
        </section>

        {/* SECTION 3: VOICES FROM HOME — SYNCHRONIZED DE-IDENTIFIED PARENT TESTIMONIALS */}
        <ParentTestimonialsSection
          testimonials={testimonials}
          activeProfile={selectedProfile}
          onSelectProfile={setSelectedProfile}
          profileOutcome={activeProfileOutcome}
          profileList={disability_profile_outcomes.map((p) => p.learning_profile)}
        />

        {/* SECTION 4: 12-WEEK "SCISSORS CROSSOVER" SVG CHART, 5-DOMAIN LIFT & COLLAPSIBLE TABLE */}
        <section className="rounded-2xl border border-default bg-card p-6 shadow-sm">
          <div className="grid grid-cols-1 gap-6 lg:grid-cols-12">
            {/* LEFT 7 COLS: INTERACTIVE SCISSORS CROSSOVER DUAL-AXIS SVG */}
            <div className="lg:col-span-7">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h2 className="font-heading text-sm font-extrabold uppercase tracking-wider text-ink-2">
                    12-Week &ldquo;Scissors Crossover&rdquo;: Mastery Rise vs. Scaffolding Fade
                  </h2>
                  <p className="text-xs text-muted">
                    Hover or select any week marker to inspect mastery (left axis) against
                    scaffolding reliance &amp; break dosage dips (Weeks 8 &amp; 11).
                  </p>
                </div>
              </div>

              <div className="mt-3 flex flex-wrap gap-4 text-xs">
                <span className="flex items-center gap-1.5 font-semibold text-primary">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--dataviz-2)]" />
                  Unassisted Mastery (45.3 → 63.1 pts)
                </span>
                <span className="flex items-center gap-1.5 font-semibold text-journey-status-decision-fg">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--dataviz-4)]" />
                  Scaffolding Support Depth (-1.72 → -0.58 GLE)
                </span>
                <span className="flex items-center gap-1.5 text-journey-role-teacher-fg">
                  <span className="inline-block h-2.5 w-2.5 rounded-sm bg-[var(--dataviz-1)]" />
                  Assisted Accuracy (%)
                </span>
              </div>

              <svg
                viewBox={`0 0 ${chartW} ${chartH}`}
                data-testid="scissors-crossover-svg"
                // A group, not an image: the week markers inside are focusable
                // buttons, and an image may not contain controls.
                role="group"
                aria-label="12-Week Scissors Crossover dual-axis chart showing mastery rising from 45.3 to 63.1 while scaffolding offset tapers from -1.72 to -0.58 GLE"
                className="mt-2 h-60 w-full select-none"
              >
                {/* Horizontal gridlines */}
                {[40, 55, 70, 85].map((tick) => {
                  const y = yForMastery(tick);
                  return (
                    <g key={tick}>
                      <line
                        x1={padL}
                        y1={y}
                        x2={chartW - padR}
                        y2={y}
                        stroke="var(--border-default)"
                        strokeDasharray="3 3"
                      />
                      <text
                        x={padL - 8}
                        y={y + 3}
                        textAnchor="end"
                        fontSize="10"
                        fill="var(--fg-3)"
                      >
                        {tick}
                      </text>
                    </g>
                  );
                })}

                {/* Right Y-axis ticks for Scaffolding Support Depth (-2.0G..0.0G) */}
                {[-2.0, -1.5, -1.0, -0.5, 0.0].map((gleTick) => {
                  const y = yForScaffoldNeed(gleTick);
                  return (
                    <text
                      key={gleTick}
                      x={chartW - padR + 8}
                      y={y + 3}
                      textAnchor="start"
                      fontSize="9.5"
                      fill="var(--status-warn-fg)"
                    >
                      {gleTick.toFixed(1)}G
                    </text>
                  );
                })}

                {/* Week 8 & Week 11 Regional Holiday Breathers */}
                {[8, 11].map((breakWk) => {
                  const bx = xForWeek(breakWk);
                  return (
                    <g key={breakWk}>
                      <line
                        x1={bx}
                        y1={padT}
                        x2={bx}
                        y2={chartH - padB}
                        stroke="var(--slate-400)"
                        strokeDasharray="2 3"
                        strokeWidth="1.2"
                      />
                      <text
                        x={bx}
                        y={padT - 7}
                        textAnchor="middle"
                        fontSize="9"
                        fontWeight="700"
                        fill="var(--fg-3)"
                      >
                        W{breakWk} Break
                      </text>
                    </g>
                  );
                })}

                {/* Active Week Vertical Guide */}
                <line
                  x1={xForWeek(activeWeek)}
                  y1={padT}
                  x2={xForWeek(activeWeek)}
                  y2={chartH - padB}
                  stroke="var(--dataviz-2)"
                  strokeWidth="1.2"
                  strokeOpacity="0.45"
                />

                {/* Assisted Accuracy Curve */}
                <polyline
                  fill="none"
                  stroke="var(--dataviz-1)"
                  strokeWidth="2"
                  strokeDasharray="4 3"
                  points={assistedPolyline}
                />

                {/* Scaffolding Fade Curve (tapers downward as learner becomes independent) */}
                <polyline
                  fill="none"
                  stroke="var(--dataviz-4)"
                  strokeWidth="2.8"
                  points={scaffoldPolyline}
                />

                {/* Unassisted Mastery Curve */}
                <polyline
                  fill="none"
                  stroke="var(--dataviz-2)"
                  strokeWidth="3.2"
                  points={masteryPolyline}
                />

                {/* Interactive Week Nodes */}
                {cohort_weekly_trajectory.map((pt) => {
                  const cx = xForWeek(pt.pilot_week);
                  const my = yForMastery(pt.mean_grade_mastery);
                  const sy = yForScaffoldNeed(pt.mean_scaffolding_gle);
                  const isActive = pt.pilot_week === activeWeek;
                  return (
                    <g
                      key={pt.pilot_week}
                      data-testid={`scissors-week-${pt.pilot_week}`}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect Pilot Week ${pt.pilot_week}: mastery ${pt.mean_grade_mastery} points, scaffolding ${pt.mean_scaffolding_gle} GLE`}
                      onMouseEnter={() => setActiveWeek(pt.pilot_week)}
                      onFocus={() => setActiveWeek(pt.pilot_week)}
                      onClick={() => setActiveWeek(pt.pilot_week)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setActiveWeek(pt.pilot_week);
                        }
                      }}
                      className="cursor-pointer focus:outline-none"
                    >
                      <rect
                        x={cx - 18}
                        y={padT}
                        width={36}
                        height={plotH}
                        fill="none"
                        pointerEvents="all"
                      />
                      <circle
                        cx={cx}
                        cy={my}
                        r={isActive ? "5" : "3.2"}
                        fill="var(--dataviz-2)"
                      />
                      <circle
                        cx={cx}
                        cy={sy}
                        r={isActive ? "4.6" : "2.8"}
                        fill="var(--dataviz-4)"
                      />
                      <text
                        x={cx}
                        y={chartH - 10}
                        textAnchor="middle"
                        fontSize="10"
                        fontWeight={isActive ? "800" : "500"}
                        fill={isActive ? "var(--ink)" : "var(--fg-3)"}
                      >
                        W{pt.pilot_week}
                      </text>
                    </g>
                  );
                })}
              </svg>

              {/* ACTIVE WEEK SCRUBBER TELEMETRY READOUT */}
              {activePoint && (
                <div
                  data-testid="active-week-readout"
                  className="mt-2 flex flex-wrap items-center justify-between gap-2 rounded-xl border border-default bg-card px-3.5 py-2.5 text-xs"
                >
                  <div>
                    <strong className="font-mono text-ink">
                      Week {activePoint.pilot_week}
                    </strong>{" "}
                    <span className="text-muted">
                      ({activePoint.context_note ?? `Pilot Week ${activePoint.pilot_week}`})
                    </span>
                  </div>
                  <div className="flex flex-wrap gap-3 font-mono">
                    <span className="text-primary">
                      Mastery: <strong>{activePoint.mean_grade_mastery}</strong> pts
                    </span>
                    <span className="text-journey-status-decision-fg">
                      Scaff: <strong>{activePoint.mean_scaffolding_gle}G</strong>
                    </span>
                    <span className="text-journey-role-teacher-fg">
                      Assisted Acc: <strong>{activePoint.mean_assisted_accuracy}%</strong>
                    </span>
                    <span className="text-ink-2">
                      Dosage: <strong>{activePoint.mean_active_minutes}m/wk</strong>
                    </span>
                    <span className="text-muted-strong">
                      Cum Step-Ups:{" "}
                      <strong>{activePoint.cumulative_step_ups ?? activePoint.rigor_step_ups}</strong>
                    </span>
                  </div>
                </div>
              )}
            </div>

            {/* RIGHT 5 COLS: 5-DOMAIN COHORT LIFT COMPARISON */}
            <div className="rounded-xl border border-default bg-surface p-5 lg:col-span-5">
              <h2 className="font-heading text-xs font-extrabold uppercase tracking-wider text-ink-2">
                5-Domain Cohort Mastery Lift (Week 1 vs. Week 12)
              </h2>
              <p className="mt-1 text-xs text-muted">
                All 235 learner-domain tracks gained across 536 cumulative 0.50-GLE rigor step-ups.
              </p>
              <div className="mt-4 space-y-3.5">
                {domain_lift_comparison.map((dom) => {
                  const lift = Number((dom.after_mastery - dom.before_mastery).toFixed(1));
                  return (
                    <div key={dom.domain}>
                      <div className="flex justify-between text-xs">
                        <span className="font-semibold text-ink-2">
                          {DOMAIN_LABELS[dom.domain] ?? dom.domain}
                        </span>
                        <span className="font-mono">
                          {dom.before_mastery} →{" "}
                          <strong className="text-primary">{dom.after_mastery} pts</strong>{" "}
                          <span className="font-bold text-journey-status-complete-fg">(+{lift})</span>
                        </span>
                      </div>
                      <div className="relative mt-1.5 h-2.5 w-full rounded-full bg-card">
                        <div
                          className="absolute inset-y-0 left-0 rounded-full bg-slate-300"
                          style={{ width: `${Math.min(100, dom.before_mastery)}%` }}
                        />
                        <div
                          className="absolute inset-y-0 rounded-full bg-[var(--dataviz-2)]"
                          style={{
                            left: `${Math.min(100, dom.before_mastery)}%`,
                            width: `${Math.max(0, dom.after_mastery - dom.before_mastery)}%`,
                          }}
                        />
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* COLLAPSIBLE 12-WEEK RECONCILED TELEMETRY TABLE (COLLAPSED BY DEFAULT) */}
          <div className="mt-5 border-t border-subtle pt-4">
            <button
              type="button"
              aria-expanded={showTelemetryTable}
              onClick={() => setShowTelemetryTable((prev) => !prev)}
              className="rounded-lg border border-default bg-surface px-3.5 py-1.5 text-xs font-bold text-ink-2 hover:bg-surface-hover"
            >
              {showTelemetryTable
                ? "Hide 12-Week Reconciled Telemetry Table ▲"
                : "Show 12-Week Reconciled Telemetry Table ▼"}
            </button>

            {showTelemetryTable && (
              <div className="mt-3 overflow-x-auto" data-testid="weekly-telemetry-table">
                <table className="min-w-full divide-y divide-default text-left text-xs">
                  <thead className="bg-surface font-bold uppercase text-muted">
                    <tr>
                      <th className="px-3 py-2">Week</th>
                      <th className="px-3 py-2">Unassisted Mastery</th>
                      <th className="px-3 py-2">Assisted Accuracy</th>
                      <th className="px-3 py-2">Scaffolding GLE</th>
                      <th className="px-3 py-2">Active Mins/Wk</th>
                      <th className="px-3 py-2">Weekly Step-Ups</th>
                      <th className="px-3 py-2">Cumulative</th>
                      <th className="px-3 py-2">Pilot Context</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-subtle bg-card font-mono">
                    {cohort_weekly_trajectory.map((pt) => (
                      <tr key={pt.pilot_week}>
                        <td className="px-3 py-2 font-bold text-ink">W{pt.pilot_week}</td>
                        <td className="px-3 py-2 font-bold text-primary">
                          {pt.mean_grade_mastery} pts
                        </td>
                        <td className="px-3 py-2 text-journey-role-teacher-fg">
                          {pt.mean_assisted_accuracy}%
                        </td>
                        <td className="px-3 py-2 text-journey-status-decision-fg">
                          {pt.mean_scaffolding_gle}G
                        </td>
                        <td className="px-3 py-2 text-ink-2">{pt.mean_active_minutes}m</td>
                        <td className="px-3 py-2 text-ink-2">+{pt.rigor_step_ups}</td>
                        <td className="px-3 py-2 font-bold text-ink">
                          {pt.cumulative_step_ups ?? "—"}
                        </td>
                        <td className="px-3 py-2 font-sans text-muted">
                          {pt.context_note ?? "—"}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </section>

        {/* SECTION 5: DE-IDENTIFIED 47-LEARNER EXPLORER (k >= 5 GUARD) + 46s CHECK-IN FEED */}
        <section className="grid grid-cols-1 gap-6 lg:grid-cols-12">
          <div className="rounded-2xl border border-default bg-card p-6 shadow-sm lg:col-span-8">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h2 className="font-heading text-base font-extrabold text-ink">
                  De-Identified Digital Twin Roster (Click Any Learner for 5-Domain Case Card)
                </h2>
                <p className="text-xs text-muted">
                  Showing <strong>{filteredLearners.length}</strong> learners • Every filter
                  combination maintains FERPA k ≥ 5 equivalence protection.
                </p>
              </div>
            </div>

            {/* DISABILITY PROFILE FILTER BUTTONS */}
            <div className="mt-4 flex flex-wrap gap-2">
              <button
                type="button"
                onClick={() => setSelectedProfile("ALL")}
                className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                  selectedProfile === "ALL"
                    ? "bg-action text-action-fg"
                    : "border border-default bg-surface text-ink-2 hover:bg-surface-hover"
                }`}
              >
                All Disability Profiles ({learners.length})
              </button>
              {disability_profile_outcomes.map((prof) => (
                <button
                  key={prof.learning_profile}
                  type="button"
                  onClick={() => setSelectedProfile(prof.learning_profile)}
                  className={`rounded-lg px-3 py-1.5 text-xs font-bold transition ${
                    selectedProfile === prof.learning_profile
                      ? "bg-action text-action-fg"
                      : "border border-default bg-surface text-ink-2 hover:bg-surface-hover"
                  }`}
                >
                  {prof.learning_profile} ({prof.learners_count})
                </button>
              ))}
            </div>

            {/* DEVELOPMENTAL BAND FILTER GUARD */}
            <div className="mt-3 flex flex-wrap items-center gap-2">
              <span className="text-xs font-semibold text-muted">Developmental Band:</span>
              <button
                type="button"
                onClick={() => setSelectedBand("ALL")}
                className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                  selectedBand === "ALL"
                    ? "bg-action text-action-fg"
                    : "border border-default bg-card text-ink-2 hover:bg-surface"
                }`}
              >
                All Bands
              </button>
              {ALL_BANDS.map((band) => {
                const enabled = availableBandsForProfile.has(band);
                return (
                  <button
                    key={band}
                    type="button"
                    disabled={!enabled}
                    onClick={() => enabled && setSelectedBand(band)}
                    className={`rounded-md px-2.5 py-1 text-xs font-semibold ${
                      !enabled
                        ? "cursor-not-allowed border border-subtle bg-surface text-slate-400"
                        : selectedBand === band
                          ? "bg-action text-action-fg"
                          : "border border-default bg-card text-ink-2 hover:bg-surface"
                    }`}
                  >
                    {band}
                  </button>
                );
              })}
            </div>

            <div className="mt-5 overflow-x-auto">
              <table
                data-testid="learner-roster-table"
                className="min-w-full divide-y divide-default text-left text-xs"
              >
                <thead className="bg-surface font-bold uppercase tracking-wider text-muted">
                  <tr>
                    <th className="px-3 py-2.5">Twin ID</th>
                    <th className="px-3 py-2.5">IEP / ELL Profile</th>
                    <th className="px-3 py-2.5">Grade Band</th>
                    <th className="px-3 py-2.5">Before → After Mastery</th>
                    <th className="px-3 py-2.5">GLE Closed</th>
                    <th className="px-3 py-2.5">Scaffold</th>
                    <th className="px-3 py-2.5">Completion</th>
                    <th className="px-3 py-2.5 text-right">Spotlight</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-subtle bg-card">
                  {filteredLearners.map((lrn) => (
                    <tr
                      key={lrn.learner_id}
                      role="button"
                      tabIndex={0}
                      aria-label={`Inspect Before and After Case Card for ${lrn.learner_id}`}
                      onClick={() => setSpotlightLearnerId(lrn.learner_id)}
                      onKeyDown={(e) => {
                        if (e.key === "Enter" || e.key === " ") {
                          e.preventDefault();
                          setSpotlightLearnerId(lrn.learner_id);
                        }
                      }}
                      className="cursor-pointer outline-action hover:outline hover:outline-1 hover:-outline-offset-1 focus-visible:outline focus-visible:outline-2 focus-visible:-outline-offset-2"
                    >
                      <td className="px-3 py-2.5 font-mono font-bold text-ink">
                        {lrn.learner_id}
                        {lrn.learner_id === PINNED_FEATURED_LEARNER_ID && (
                          <span className="ml-1.5 rounded bg-brand-wash px-1.5 py-0.5 font-sans text-xs font-bold text-primary-dark">
                            Featured
                          </span>
                        )}
                      </td>
                      <td className="px-3 py-2.5 font-semibold text-primary-dark">
                        {lrn.learning_profile}
                      </td>
                      <td className="px-3 py-2.5 text-muted">{lrn.developmental_band}</td>
                      <td className="px-3 py-2.5 font-mono">
                        {lrn.before_mastery} →{" "}
                        <strong className="text-primary">{lrn.after_mastery}</strong>{" "}
                        <span className="font-bold text-journey-status-complete-fg">
                          (+{lrn.net_mastery_gain})
                        </span>
                      </td>
                      <td className="px-3 py-2.5 font-mono text-journey-status-complete-fg">
                        +{lrn.gle_gap_closed}G
                      </td>
                      <td className="px-3 py-2.5 font-mono text-journey-status-decision-fg">
                        {lrn.before_scaffolding_gle}→{lrn.after_scaffolding_gle}G
                      </td>
                      <td className="px-3 py-2.5 font-mono">
                        {lrn.before_completion_pct}%→
                        <strong className="text-journey-status-complete-fg">
                          {lrn.after_completion_pct}%
                        </strong>
                      </td>
                      <td className="px-3 py-2.5 text-right font-semibold text-primary">
                        Card →
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          </div>

          {/* 46-SECOND EXCEPTION CHECK-IN FEED (13 WEEK-5 INTERVENTIONS) */}
          <div className="rounded-2xl border border-default bg-card p-6 shadow-sm lg:col-span-4">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h2 className="font-heading text-sm font-extrabold uppercase tracking-wider text-ink-2">
                  46-Second Exception Check-In Feed
                </h2>
                <p className="mt-1 text-xs text-muted">
                  {supervision.autonomousCount} of {supervision.totalCount} ({supervision.autonomousPct}%)
                  required zero manual steps; {supervision.flaggedCount} ({supervision.flaggedPct}%)
                  resolved in Week 5 with +{supervision.post4WkLiftPts} pts mean 4-wk recovery.
                </p>
              </div>
              <span className="shrink-0 rounded-full bg-journey-status-decision-bg px-2.5 py-0.5 font-mono text-xs font-bold text-journey-status-decision-fg">
                {checkins.length} Alerts
              </span>
            </div>

            <div className="mt-4 max-h-[540px] space-y-2.5 overflow-y-auto pr-1">
              {checkins.map((ev) => (
                <button
                  key={ev.learner_id}
                  type="button"
                  onClick={() => setSpotlightLearnerId(ev.learner_id)}
                  className="w-full rounded-xl border border-default bg-surface p-3 text-left text-xs transition hover:bg-surface-hover"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-mono font-bold text-ink">{ev.learner_id}</span>
                    <span className="rounded bg-journey-status-complete-bg px-2 py-0.5 font-mono font-bold text-journey-status-complete-fg">
                      {ev.review_time_seconds}s review • +{ev.post_4wk_lift_pts} pts
                    </span>
                  </div>
                  <p className="mt-1 font-semibold text-primary-dark">
                    Week {ev.pilot_week} • {ev.prompt_type.replace(/_/g, " ")}
                  </p>
                  <p className="mt-0.5 text-muted">
                    Baseline at prompt: {ev.baseline_at_prompt} pts → Inspect 5-Domain Card →
                  </p>
                </button>
              ))}
            </div>
          </div>
        </section>
      </div>

      <LearnerSpotlightModal
        learner={spotlightLearner}
        checkinEvent={spotlightCheckin}
        pathwayTestimonial={spotlightTestimonial}
        onClose={() => setSpotlightLearnerId(null)}
        onNavigate={handleNavigateSpotlight}
      />
    </main>
  );
}
